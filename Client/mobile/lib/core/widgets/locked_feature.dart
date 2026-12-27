import 'package:material_ui/material_ui.dart';

import '../network/api_error.dart';
import '../theme/app_theme.dart';
import 'ui.dart';

/// Stands in for a feature the account does not have. Says only that: store
/// rules allow no price, package name, button or link here.
class LockedFeature extends StatelessWidget {
  const LockedFeature({super.key, required this.title});
  final String title;

  @override
  Widget build(BuildContext context) => PaperCard(
    padding: const EdgeInsets.all(16),
    child: Row(
      children: [
        const Icon(Icons.lock_outline, color: BetikColors.ashGray),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: serif(size: 16, weight: FontWeight.w700)),
              const SizedBox(height: 2),
              Text(ApiException.lockedMessage, style: sans(size: 13, color: BetikColors.graphite)),
            ],
          ),
        ),
      ],
    ),
  );
}
