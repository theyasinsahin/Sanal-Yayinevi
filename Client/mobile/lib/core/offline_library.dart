import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';

import 'network/api_error.dart';
import 'network/graphql_client.dart';

const offlineBookQuery = r'''
query OfflineBook($bookId: ID!) {
  offlineBook(bookId: $bookId) { bookId title authorName imageUrl version expiresAt chapters { id title content } }
}''';
const offlineCheckInQuery = r'''
query OfflineCheckIn($bookIds: [ID!]!) {
  offlineCheckIn(bookIds: $bookIds) { expiresAt books { bookId version } }
}''';

/// One book kept on this device. Its text lies in a file of its own.
class OfflineBook {
  const OfflineBook({required this.id, required this.title, required this.author, required this.version, required this.expiresAt});
  final String id;
  final String title;
  final String author;
  final String version;
  final DateTime expiresAt;

  factory OfflineBook.fromJson(Map<dynamic, dynamic> json) => OfflineBook(
    id: '${json['id']}',
    title: '${json['title'] ?? ''}',
    author: '${json['author'] ?? ''}',
    version: '${json['version'] ?? ''}',
    expiresAt: DateTime.parse('${json['expiresAt']}').toUtc(),
  );
  Map<String, dynamic> toJson() => {
    'id': id,
    'title': title,
    'author': author,
    'version': version,
    'expiresAt': expiresAt.toIso8601String(),
  };
  OfflineBook until(DateTime value) => OfflineBook(id: id, title: title, author: author, version: version, expiresAt: value);
}

typedef OfflineChapter = ({String id, String title, String content});

/// The books a member took along. The copies belong to one account: they are
/// erased when it signs out, when another account signs in, when the right is
/// gone, and when the device has not reached the server for 30 days. Reading
/// them earns no points, because no reading session runs.
class OfflineLibrary extends ChangeNotifier {
  OfflineLibrary({required this.api, Future<Directory> Function()? directory, DateTime Function()? now})
    : _directory = directory ?? _supportDirectory,
      _now = now ?? DateTime.now;

  static const maxBooks = 10;
  static Future<Directory> _supportDirectory() async => Directory('${(await getApplicationSupportDirectory()).path}/offline');

  final GraphQLClient api;
  final Future<Directory> Function() _directory;
  final DateTime Function() _now;

  String? _owner;
  DateTime? _seenAt;
  List<OfflineBook> _books = const [];

  /// Grows with every erase, so that a download under way does not bring a book back.
  int _generation = 0;
  Future<void> _writes = Future.value();
  bool _checking = false;

  List<OfflineBook> get books => List.unmodifiable(_books);
  bool has(String bookId) => _books.any((book) => book.id == bookId);

  Future<File> _file(String name) async => File('${(await _directory()).path}/$name');
  // Ids come from the server; anything unexpected must not become a path.
  String _bookFile(String id) => 'book-${id.replaceAll(RegExp('[^A-Za-z0-9]'), '_')}.json';

  /// Reads the list at start and drops what is out of date.
  Future<void> open() async {
    try {
      final file = await _file('index.json');
      if (!await file.exists()) return await eraseAll();
      final index = jsonDecode(await file.readAsString()) as Map;
      _owner = index['owner'] as String?;
      _seenAt = DateTime.tryParse('${index['seenAt']}');
      _books = [for (final book in index['books'] as List) OfflineBook.fromJson(book as Map)];
    } on MissingPluginException {
      return; // No device storage here, e.g. in widget tests.
    } catch (_) {
      // An unreadable list leaves files nobody can open: start clean.
      await eraseAll();
      return;
    }
    await dropExpired();
  }

  bool _expired(OfflineBook book, DateTime now) => !book.expiresAt.isAfter(now);

  /// Erases the copies whose 30 days are over. A clock turned back counts as over, too.
  Future<void> dropExpired() async {
    final now = _now().toUtc(), seen = _seenAt;
    if (seen != null && now.isBefore(seen.subtract(const Duration(days: 1)))) return eraseAll();
    final gone = _books.where((book) => _expired(book, now)).toList();
    _seenAt = now;
    if (gone.isNotEmpty) await _drop(gone);
  }

  /// Who is signed in now. A session that ran out keeps the books of its owner; signing out does not.
  Future<void> onSession({String? userId, required bool ranOut}) async {
    if (userId == null) {
      if (!ranOut && _owner != null) {
        await eraseAll();
        _owner = null;
      }
      return;
    }
    if (_owner != null && _owner != userId) await eraseAll();
    _owner = userId;
    await checkIn();
  }

  Future<void> save(String bookId) async {
    final owner = _owner;
    if (owner == null) throw ApiException(ApiErrorKind.unauthenticated, ApiException.unauthenticatedMessage);
    if (!has(bookId) && _books.length >= maxBooks) {
      throw ApiException(ApiErrorKind.validation, 'Aynı anda en fazla $maxBooks kitap indirebilirsin. Önce birini sil.');
    }
    final generation = _generation;
    final data = (await api.run(offlineBookQuery, variables: {'bookId': bookId}))['offlineBook'];
    if (data is! Map) throw ApiException(ApiErrorKind.server, ApiException.genericMessage);
    await _serial(() async {
      if (generation != _generation) return;
      final file = await _file(_bookFile(bookId));
      await file.parent.create(recursive: true);
      await file.writeAsString(jsonEncode(data['chapters']), flush: true);
      final book = OfflineBook(
        id: bookId,
        title: '${data['title'] ?? ''}',
        author: '${data['authorName'] ?? ''}',
        version: '${data['version'] ?? ''}',
        expiresAt: DateTime.parse('${data['expiresAt']}').toUtc(),
      );
      _books = [..._books.where((item) => item.id != bookId), book];
      await _writeIndex();
    });
    notifyListeners();
  }

  Future<void> remove(String bookId) => _drop(_books.where((book) => book.id == bookId).toList());

  /// The chapters of a kept book, or null when there is no copy to read any more.
  Future<List<OfflineChapter>?> read(String bookId) async {
    await dropExpired();
    if (!has(bookId)) return null;
    try {
      final chapters = jsonDecode(await (await _file(_bookFile(bookId))).readAsString()) as List;
      return [
        for (final chapter in chapters.cast<Map>())
          (id: '${chapter['id']}', title: '${chapter['title'] ?? ''}', content: '${chapter['content'] ?? ''}'),
      ];
    } catch (_) {
      await remove(bookId);
      return null;
    }
  }

  /// Asks the server what may stay. Without a connection nothing changes until the 30 days are over.
  Future<void> checkIn() async {
    await dropExpired();
    if (_books.isEmpty || _checking) return;
    _checking = true;
    final generation = _generation;
    try {
      final data = (await api.run(
        offlineCheckInQuery,
        variables: {
          'bookIds': [for (final book in _books) book.id],
        },
      ))['offlineCheckIn'];
      if (data is! Map || generation != _generation) return;
      final versions = {for (final book in (data['books'] as List).cast<Map>()) '${book['bookId']}': '${book['version']}'};
      final until = DateTime.parse('${data['expiresAt']}').toUtc();
      await _drop(_books.where((book) => !versions.containsKey(book.id)).toList());
      final changed = [
        for (final book in _books)
          if (versions[book.id] != book.version) book.id,
      ];
      await _serial(() async {
        if (generation != _generation) return;
        _books = [for (final book in _books) book.until(until)];
        await _writeIndex();
      });
      for (final id in changed) {
        if (has(id)) await save(id);
      }
    } on ApiException catch (error) {
      if (error.isLocked) await eraseAll();
    } catch (error) {
      debugPrint('Offline check-in failed: $error');
    } finally {
      _checking = false;
      notifyListeners();
    }
  }

  Future<void> eraseAll() async {
    _generation++;
    _books = const [];
    _seenAt = null;
    notifyListeners();
    await _serial(() async {
      try {
        final directory = await _directory();
        if (await directory.exists()) await directory.delete(recursive: true);
      } on MissingPluginException {
        // Nothing can have been stored.
      }
    });
  }

  Future<void> _drop(List<OfflineBook> gone) async {
    if (gone.isEmpty) return;
    final ids = {for (final book in gone) book.id};
    _books = _books.where((book) => !ids.contains(book.id)).toList();
    await _serial(() async {
      for (final id in ids) {
        final file = await _file(_bookFile(id));
        if (await file.exists()) await file.delete();
      }
      await _writeIndex();
    });
    notifyListeners();
  }

  Future<void> _writeIndex() async {
    final file = await _file('index.json');
    await file.parent.create(recursive: true);
    _seenAt = _now().toUtc();
    await file.writeAsString(jsonEncode({'owner': _owner, 'seenAt': _seenAt!.toIso8601String(), 'books': _books}), flush: true);
  }

  /// One change of the files at a time.
  Future<void> _serial(Future<void> Function() change) {
    final next = _writes.then((_) => change());
    _writes = next.catchError((Object error) => debugPrint('Offline files: $error'));
    return next;
  }
}
