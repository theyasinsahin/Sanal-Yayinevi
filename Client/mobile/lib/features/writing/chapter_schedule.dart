import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/app_services.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/locked_feature.dart';
import '../../core/widgets/ui.dart';
import 'chapter_autosave.dart';

const _right = 'AUTHOR_SCHEDULED_CHAPTERS';
const _scheduleMutation = r'''
mutation ScheduleChapter($chapterId: ID!, $publishAt: DateTime!) {
  scheduleChapter(chapterId: $chapterId, publishAt: $publishAt) { id publishAt scheduleState }
}''';
const _cancelMutation = r'''
mutation CancelChapterSchedule($chapterId: ID!) {
  cancelChapterSchedule(chapterId: $chapterId) { id publishAt scheduleState }
}''';

/// Asks for a day and an hour on the phone's own clock; null when given up.
Future<DateTime?> pickPublishTime(BuildContext context, {DateTime? current}) async {
  final now = DateTime.now();
  final start = current != null && current.isAfter(now) ? current.toLocal() : DateTime(now.year, now.month, now.day + 1, now.hour);
  final day = await showDatePicker(
    context: context,
    initialDate: start,
    firstDate: now,
    lastDate: now.add(const Duration(days: 364)),
    helpText: 'Hangi gün yayınlansın?',
  );
  if (day == null || !context.mounted) return null;
  final hour = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(start), helpText: 'Saat kaçta yayınlansın?');
  return hour == null ? null : DateTime(day.year, day.month, day.day, hour.hour, hour.minute);
}

/// Publication time of a hidden chapter of a published book.
class ChapterScheduleBar extends StatelessWidget {
  const ChapterScheduleBar({super.key, required this.chapter, required this.busy, required this.run, this.pickTime = pickPublishTime});
  final ChapterDraft chapter;
  final bool busy;

  /// Stores pending text, runs the action, shows its failure and reloads the book.
  final Future<void> Function(Future<void> Function() action) run;
  final Future<DateTime?> Function(BuildContext context, {DateTime? current}) pickTime;

  Future<void> _choose(BuildContext context) async {
    final time = await pickTime(context, current: chapter.publishAt);
    if (time == null || !context.mounted) return;
    if (!time.isAfter(DateTime.now())) return showToast(context, 'İleri bir tarih ve saat seç.', type: ToastType.error);
    final api = context.services.api;
    await run(() => api.run(_scheduleMutation, variables: {'chapterId': chapter.id, 'publishAt': time.toUtc().toIso8601String()}));
  }

  @override
  Widget build(BuildContext context) {
    final state = chapter.scheduleState, planned = state == 'SCHEDULED';
    final allowed = context.watch<AuthController>().user?.can(_right) ?? true;
    if (!allowed && state == null) {
      return const Padding(
        padding: EdgeInsets.fromLTRB(16, 4, 16, 4),
        child: LockedFeature(title: 'Zamanlı bölüm yayını'),
      );
    }
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            planned
                ? '${formatDateTime(chapter.publishAt)} tarihinde kendiliğinden yayınlanacak.'
                : state == 'BLOCKED'
                ? 'Planlanan zamanda yayınlanamadı. Nedeni bildirimlerinde.'
                : 'Bu bölüm gizli. İleri bir tarihte kendiliğinden yayınlanabilir.',
            style: sans(size: 13, color: state == 'BLOCKED' ? BetikColors.danger : BetikColors.graphite),
          ),
          Wrap(
            spacing: 8,
            children: [
              if (allowed)
                TextButton(onPressed: busy ? null : () => _choose(context), child: Text(planned ? 'Zamanı değiştir' : 'Yayın zamanı seç')),
              if (state != null)
                TextButton(
                  onPressed: busy ? null : () => run(() => context.services.api.run(_cancelMutation, variables: {'chapterId': chapter.id})),
                  child: const Text('Planı kaldır'),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
