import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/app_services.dart';
import '../../core/network/api_error.dart';
import '../../core/network/graphql_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/locked_feature.dart';
import '../../core/widgets/ui.dart';

const readerAppearanceQuery = 'query ReaderAppearance { me { id readerAppearance { background font spacing width } } }';
const updateReaderAppearanceMutation = r'''
mutation UpdateReaderAppearance($appearance: ReaderAppearanceInput!) {
  updateReaderAppearance(appearance: $appearance) { id readerAppearance { background font spacing width } }
}''';

/// How the book page looks. Without a choice of the member the page keeps the
/// app's own paper, type and spacing; the server names are the website's.
@immutable
class ReaderLook {
  const ReaderLook({this.background, this.font, this.spacing = 'NORMAL', this.width = 'NORMAL'});
  final String? background;
  final String? font;
  final String spacing;
  final String width;

  static const choices = {
    'background': ('Arka plan', {'PAPER': 'Kâğıt', 'SEPIA': 'Sepya', 'GRAY': 'Gri', 'NIGHT': 'Gece'}),
    'font': ('Yazı tipi', {'LITERATA': 'Literata', 'COURIER': 'Courier Prime', 'BASKERVILLE': 'Libre Baskerville', 'INTER': 'Inter'}),
    'spacing': ('Satır aralığı', {'TIGHT': 'Sık', 'NORMAL': 'Normal', 'WIDE': 'Geniş'}),
    'width': ('Metin genişliği', {'NARROW': 'Dar', 'NORMAL': 'Normal', 'WIDE': 'Geniş'}),
  };

  static ReaderLook? maybe(Object? json) => json is Map
      ? ReaderLook(
          background: json['background'] as String?,
          font: json['font'] as String?,
          spacing: '${json['spacing'] ?? 'NORMAL'}',
          width: '${json['width'] ?? 'NORMAL'}',
        )
      : null;

  Map<String, String> toJson() => {'background': background ?? 'PAPER', 'font': font ?? 'BASKERVILLE', 'spacing': spacing, 'width': width};
  ReaderLook change(String key, String value) => ReaderLook.maybe({...toJson(), key: value})!;

  bool get night => background == 'NIGHT';
  // The same colors as the website's reader (Client/src/index.css).
  Color? get page => switch (background) {
    'SEPIA' => const Color(0xFFF1E4C8),
    'GRAY' => const Color(0xFFE6E7E8),
    'NIGHT' => const Color(0xFF050505),
    _ => null,
  };
  Color get ink => switch (background) {
    'SEPIA' => const Color(0xFF3B2C1A),
    'GRAY' => const Color(0xFF202427),
    'NIGHT' => const Color(0xFFC9C4B8),
    _ => BetikColors.charcoal,
  };
  Color get soft => night ? const Color(0xFFB3AEA2) : BetikColors.graphite;
  Color get inset => night ? const Color(0xFF2A2A2A) : BetikColors.agedPaper;
  Color get link => night ? const Color(0xFFE0A070) : BetikColors.rust;
  double get leading => switch (spacing) {
    'TIGHT' => 1.5,
    'WIDE' => 2.1,
    _ => 1.75,
  };
  double get margin => switch (width) {
    'NARROW' => 40,
    'WIDE' => 10,
    _ => 18,
  };

  /// Literata and Courier Prime are not part of the app; the device's nearest typeface stands in.
  (String, List<String>) get _family {
    final apple = defaultTargetPlatform == TargetPlatform.iOS;
    return switch (font) {
      'INTER' => (BetikFonts.sans, const []),
      'LITERATA' => (apple ? 'Georgia' : 'serif', const [BetikFonts.serif]),
      'COURIER' => (apple ? 'Courier New' : 'monospace', const ['monospace']),
      _ => (BetikFonts.serif, const []),
    };
  }

  TextStyle text(double size, {FontWeight weight = FontWeight.w400, double? height}) {
    final (family, fallback) = _family;
    return serif(
      size: size,
      weight: weight,
      height: height ?? leading,
      color: ink,
    ).copyWith(fontFamily: family, fontFamilyFallback: fallback);
  }

  TextStyle heading(double size, {FontWeight weight = FontWeight.w700, double? height}) =>
      text(size, weight: weight, height: height ?? 1.3);
}

/// Hands the look to the text below it and paints the page.
class ReaderLookScope extends StatelessWidget {
  const ReaderLookScope({super.key, required this.look, required this.child});
  final ReaderLook look;
  final Widget child;

  static ReaderLook of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<_InheritedLook>()?.look ?? const ReaderLook();

  @override
  Widget build(BuildContext context) {
    final page = look.page;
    final scoped = _InheritedLook(look: look, child: child);
    if (page == null) return scoped;
    final theme = Theme.of(context);
    return ColoredBox(
      color: page,
      child: look.night
          // Buttons on the page keep their dark ink otherwise and could not be seen.
          ? Theme(
              data: theme.copyWith(
                iconTheme: theme.iconTheme.copyWith(color: look.ink),
                textButtonTheme: TextButtonThemeData(
                  style: TextButton.styleFrom(foregroundColor: look.ink).merge(theme.textButtonTheme.style),
                ),
              ),
              child: scoped,
            )
          : scoped,
    );
  }
}

class _InheritedLook extends InheritedWidget {
  const _InheritedLook({required this.look, required super.child});
  final ReaderLook look;
  @override
  bool updateShouldNotify(_InheritedLook oldWidget) => oldWidget.look != look;
}

Future<ReaderLook?> fetchReaderLook(GraphQLClient api) async {
  try {
    final me = (await api.run(readerAppearanceQuery))['me'];
    return me is Map ? ReaderLook.maybe(me['readerAppearance']) : null;
  } on ApiException {
    return null; // The page keeps the app's own look.
  }
}

/// The choices of the look. Every tap is on the page at once and goes back when it cannot be saved.
Future<void> showReaderLookSheet(BuildContext context, {required ReaderLook look, required ValueChanged<ReaderLook> onChanged}) =>
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(18, 16, 18, 24),
          child: context.auth.user?.can('READER_THEMES') ?? false
              ? _LookForm(look: look, onChanged: onChanged, api: context.api)
              : const LockedFeature(title: 'Okuma temaları ve yazı tipleri'),
        ),
      ),
    );

class _LookForm extends StatefulWidget {
  const _LookForm({required this.look, required this.onChanged, required this.api});
  final ReaderLook look;
  final ValueChanged<ReaderLook> onChanged;
  final GraphQLClient api;
  @override
  State<_LookForm> createState() => _LookFormState();
}

class _LookFormState extends State<_LookForm> {
  late ReaderLook _look = widget.look;
  bool _locked = false;
  int _change = 0;

  void _show(ReaderLook look) {
    widget.onChanged(look);
    if (mounted) setState(() => _look = look);
  }

  Future<void> _choose(String key, String value) async {
    final before = _look, change = ++_change;
    _show(_look.change(key, value));
    try {
      await widget.api.run(updateReaderAppearanceMutation, variables: {'appearance': _look.toJson()});
    } on ApiException catch (error) {
      if (change == _change) _show(before);
      if (!mounted) return;
      if (error.isLocked) {
        setState(() => _locked = true);
      } else {
        showToast(context, error.message, type: ToastType.error);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_locked) return const LockedFeature(title: 'Okuma temaları ve yazı tipleri');
    final current = _look.toJson();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text('Okuma görünümü', style: serif(size: 19, weight: FontWeight.w700)),
        for (final MapEntry(:key, value: (title, options)) in ReaderLook.choices.entries) ...[
          const SizedBox(height: 12),
          Label(title),
          const SizedBox(height: 4),
          Wrap(
            spacing: 6,
            runSpacing: 4,
            children: [
              for (final option in options.entries)
                ChoiceChip(label: Text(option.value), selected: current[key] == option.key, onSelected: (_) => _choose(key, option.key)),
            ],
          ),
        ],
        const SizedBox(height: 10),
        Text(
          'Literata ve Courier Prime bu cihazdaki en yakın yazı tipiyle gösterilir. Yazı boyutu ayarlardadır ve herkese açıktır.',
          style: sans(size: 12.5, color: BetikColors.ashGray, height: 1.4),
        ),
      ],
    );
  }
}
