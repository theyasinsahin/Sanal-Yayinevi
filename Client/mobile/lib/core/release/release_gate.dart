import 'dart:async';

import 'package:flutter/foundation.dart';

import '../network/graphql_client.dart';

const mobileAppConfigDocument = '''
query MobileAppConfig {
  mobileAppConfig { minimumVersion latestVersion fundingEnabled androidStoreUrl iosStoreUrl }
}''';

/// Compares `x.y.z` versions numerically (build suffixes such as `+3` are
/// ignored). Returns a negative, zero or positive number like `compareTo`.
/// Anything that is not a version compares as unknown and returns null.
int? compareVersions(String a, String b) {
  List<int>? parse(String value) {
    final match = RegExp(r'^(\d+)\.(\d+)\.(\d+)').firstMatch(value.trim());
    return match == null ? null : [for (var i = 1; i <= 3; i++) int.parse(match.group(i)!)];
  }

  final left = parse(a), right = parse(b);
  if (left == null || right == null) return null;
  for (var i = 0; i < 3; i++) {
    if (left[i] != right[i]) return left[i].compareTo(right[i]);
  }
  return 0;
}

/// Release switches the server publishes (`mobileAppConfig`).
class MobileAppConfig {
  const MobileAppConfig({
    required this.minimumVersion,
    required this.latestVersion,
    required this.fundingEnabled,
    required this.androidStoreUrl,
    required this.iosStoreUrl,
  });

  final String minimumVersion;
  final String latestVersion;
  final bool fundingEnabled;
  final String androidStoreUrl;
  final String iosStoreUrl;

  factory MobileAppConfig.fromJson(Json json) => MobileAppConfig(
    minimumVersion: json['minimumVersion'] as String? ?? '1.0.0',
    latestVersion: json['latestVersion'] as String? ?? '1.0.0',
    fundingEnabled: json['fundingEnabled'] as bool? ?? true,
    androidStoreUrl: json['androidStoreUrl'] as String? ?? '',
    iosStoreUrl: json['iosStoreUrl'] as String? ?? '',
  );

  String storeUrlFor(TargetPlatform platform) => platform == TargetPlatform.iOS ? iosStoreUrl : androidStoreUrl;
}

/// Asks the server whether this installed version is still supported.
///
/// It fails open: no network, an old server without the query, or an unknown
/// version string never lock the user out. Only a successful answer that
/// says "older than the minimum" blocks the app.
class ReleaseGate extends ChangeNotifier {
  ReleaseGate({required this.api, required this.installedVersion});

  final GraphQLClient api;

  /// Version of the running build (`pubspec.yaml` version, without build number).
  final String installedVersion;

  MobileAppConfig? _config;
  bool _loading = false;

  MobileAppConfig? get config => _config;

  bool get updateRequired {
    final minimum = _config?.minimumVersion;
    if (minimum == null) return false;
    final result = compareVersions(installedVersion, minimum);
    return result != null && result < 0;
  }

  bool get updateAvailable {
    final latest = _config?.latestVersion;
    if (latest == null || updateRequired) return false;
    final result = compareVersions(installedVersion, latest);
    return result != null && result < 0;
  }

  /// Until the server answers, payments stay available as before; the
  /// server's answer wins afterwards.
  bool get fundingEnabled => _config?.fundingEnabled ?? true;

  Future<void> refresh() async {
    if (_loading) return;
    _loading = true;
    try {
      final data = await api.run(mobileAppConfigDocument, authenticated: false);
      final raw = data['mobileAppConfig'];
      if (raw is Map) {
        _config = MobileAppConfig.fromJson(Map<String, dynamic>.from(raw));
        notifyListeners();
      }
    } catch (_) {
      // Fail open (see the class comment).
    } finally {
      _loading = false;
    }
  }
}
