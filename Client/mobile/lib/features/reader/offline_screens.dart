import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/app_services.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/network/api_error.dart';
import '../../core/offline_library.dart';
import '../../core/richtext/paragraphs.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/locked_feature.dart';
import '../../core/widgets/ui.dart';
import '../shell/shell.dart';
import 'html_view.dart';

/// Takes a published book along or removes the copy (book page, members only).
class OfflineBookButton extends StatefulWidget {
  const OfflineBookButton({super.key, required this.bookId});
  final String bookId;
  @override
  State<OfflineBookButton> createState() => _OfflineBookButtonState();
}

class _OfflineBookButtonState extends State<OfflineBookButton> {
  bool _locked = false;

  Future<void> _save() async {
    if (!(context.auth.user?.can('READER_OFFLINE') ?? false)) return setState(() => _locked = true);
    try {
      await context.services.offline.save(widget.bookId);
      if (mounted) showToast(context, 'Kitap indirildi. İnternetin yokken de okuyabilirsin.', type: ToastType.success);
    } on ApiException catch (error) {
      if (!mounted) return;
      if (error.isLocked) {
        setState(() => _locked = true);
      } else {
        showToast(context, error.message, type: ToastType.error);
      }
    } catch (_) {
      if (mounted) showToast(context, 'Kitap bu cihaza kaydedilemedi. Boş alanı kontrol et.', type: ToastType.error);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_locked) return const LockedFeature(title: 'Çevrimdışı okuma');
    return context.watch<OfflineLibrary>().has(widget.bookId)
        ? BusyButton(
            label: 'Çevrimdışı kopyayı aç',
            icon: Icons.offline_pin_outlined,
            outlined: true,
            expand: true,
            onPressed: () async => context.push('/offline/${widget.bookId}'),
          )
        : BusyButton(label: 'Çevrimdışı okumak için indir', icon: Icons.download_outlined, outlined: true, expand: true, onPressed: _save);
  }
}

/// A way to the kept books from the profile tab, also without a connection or a session.
class OfflineShelfLink extends StatelessWidget {
  const OfflineShelfLink({super.key});
  @override
  Widget build(BuildContext context) {
    final count = context.watch<OfflineLibrary>().books.length;
    if (count == 0) return const SizedBox.shrink();
    return ListTile(
      leading: const Icon(Icons.offline_pin_outlined),
      title: const Text('Çevrimdışı kitaplarım'),
      subtitle: Text('Bu cihazda $count kitap'),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => context.push('/offline'),
    );
  }
}

class OfflineBooksScreen extends StatelessWidget {
  const OfflineBooksScreen({super.key});

  Future<void> _remove(BuildContext context, OfflineBook book) async {
    final sure = await confirm(
      context,
      '“${book.title}” bu cihazdan silinir. Kitabı çevrimiçi okumaya devam edebilirsin.',
      title: 'Kopya silinsin mi?',
      confirmLabel: 'Sil',
      destructive: true,
    );
    if (sure && context.mounted) await context.services.offline.remove(book.id);
  }

  @override
  Widget build(BuildContext context) {
    final books = context.watch<OfflineLibrary>().books, signedIn = context.watch<AuthController>().isSignedIn;
    return PageScaffold(
      title: 'Çevrimdışı kitaplarım',
      body: books.isEmpty
          ? const EmptyView(
              title: 'Bu cihazda kitap yok.',
              subtitle: 'Kitap sayfasındaki indirme düğmesiyle en fazla 10 kitabı yanına alabilirsin.',
            )
          : ListView(
              padding: const EdgeInsets.all(12),
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(6, 0, 6, 10),
                  child: Text(
                    signedIn
                        ? 'Uygulama 30 gün boyunca internete bağlanmazsa kopyalar silinir. Çevrimdışı okuma puan kazandırmaz.'
                        : 'Kopyaların süresini uzatmak için internete bağlanıp giriş yap. Çevrimdışı okuma puan kazandırmaz.',
                    style: sans(size: 13, color: BetikColors.graphite, height: 1.45),
                  ),
                ),
                for (final book in books)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: PaperCard(
                      child: ListTile(
                        title: Text(book.title, style: serif(size: 16, weight: FontWeight.w700)),
                        subtitle: Text('${book.author}\n${formatLongDate(book.expiresAt)} tarihine kadar'),
                        isThreeLine: true,
                        onTap: () => context.push('/offline/${book.id}'),
                        trailing: IconButton(
                          tooltip: '${book.title} kopyasını sil',
                          icon: const Icon(Icons.delete_outline),
                          onPressed: () => _remove(context, book),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
    );
  }
}

/// Reads a kept copy: text and chapters only. Comments, bookmarks and points need the online reader.
class OfflineReaderScreen extends StatefulWidget {
  const OfflineReaderScreen({super.key, required this.bookId});
  final String bookId;
  @override
  State<OfflineReaderScreen> createState() => _OfflineReaderScreenState();
}

class _OfflineReaderScreenState extends State<OfflineReaderScreen> {
  final _scroll = ScrollController();
  late final AppServices _services = context.services;
  late final Future<List<OfflineChapter>?> _chapters = _services.offline.read(widget.bookId);
  late int _index = int.tryParse(_services.local.getString(_key) ?? '') ?? 0;
  String get _key => 'offline-chapter-${widget.bookId}';

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _open(int index) {
    setState(() => _index = index);
    if (_scroll.hasClients) _scroll.jumpTo(0);
    _services.local.setString(_key, '$index');
  }

  @override
  Widget build(BuildContext context) => FutureBuilder(
    future: _chapters,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) return const Scaffold(body: LoadingView());
      final chapters = snapshot.data;
      // Erased while it was open, too: the package ended or the member signed out.
      if (chapters == null || chapters.isEmpty || !context.watch<OfflineLibrary>().has(widget.bookId)) {
        return const PageScaffold(
          title: 'Çevrimdışı kitap',
          body: EmptyView(title: 'Bu kitabın kopyası artık cihazda yok.', subtitle: 'İnternete bağlanınca kitabı yeniden açabilirsin.'),
        );
      }
      final index = _index.clamp(0, chapters.length - 1), chapter = chapters[index];
      return PageScaffold(
        title: chapter.title,
        actions: [
          PopupMenuButton<int>(
            tooltip: 'Bölümler',
            icon: const Icon(Icons.list),
            initialValue: index,
            onSelected: _open,
            itemBuilder: (_) => [
              for (final (position, item) in chapters.indexed)
                PopupMenuItem(value: position, child: Text('${position + 1}. ${item.title}')),
            ],
          ),
        ],
        body: SingleChildScrollView(
          controller: _scroll,
          padding: const EdgeInsets.fromLTRB(18, 18, 18, 40),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final segment in segmentChapter(chapter.content))
                Padding(
                  padding: const EdgeInsets.only(bottom: 14),
                  child: HtmlBlock(segment.node, fontSize: _services.readingPreferences.fontSize),
                ),
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(onPressed: index > 0 ? () => _open(index - 1) : null, child: const Text('ÖNCEKİ BÖLÜM')),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton(
                      onPressed: index < chapters.length - 1 ? () => _open(index + 1) : null,
                      child: const Text('SONRAKİ BÖLÜM'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      );
    },
  );
}
