import 'package:material_ui/material_ui.dart';

import '../theme/app_theme.dart';
import 'ui.dart';

/// Card with an optional heading, used by the forms and lists of several features.
class PanelCard extends StatelessWidget {
  const PanelCard({super.key, required this.children, this.title, this.trailing});
  final String? title;
  final Widget? trailing;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: PaperCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (title != null || trailing != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(title ?? '', style: serif(size: 17, weight: FontWeight.w700)),
                  ),
                  if (trailing != null) trailing!,
                ],
              ),
            ),
          ...children,
        ],
      ),
    ),
  );
}

/// Small label and value pairs that wrap on narrow screens.
class StatGrid extends StatelessWidget {
  const StatGrid(this.entries, {super.key});
  final List<(String, String)> entries;

  @override
  Widget build(BuildContext context) => Wrap(
    spacing: 18,
    runSpacing: 10,
    children: [
      for (final (title, value) in entries)
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(title, style: sans(size: 11.5, color: BetikColors.ashGray)),
            Text(value, style: sans(size: 14, weight: FontWeight.w700)),
          ],
        ),
    ],
  );
}

/// Bordered information or error line.
class Notice extends StatelessWidget {
  const Notice(this.text, {super.key, this.error = false});
  final String text;
  final bool error;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(10),
    decoration: BoxDecoration(
      color: error ? const Color(0xFFFDF2F2) : BetikColors.sepiaLight,
      borderRadius: BorderRadius.circular(6),
      border: Border.all(color: error ? BetikColors.danger : BetikColors.borderHeavy),
    ),
    child: Text(text, style: sans(size: 13, color: error ? BetikColors.danger : BetikColors.graphite, height: 1.4)),
  );
}
