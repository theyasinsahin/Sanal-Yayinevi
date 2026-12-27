import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/app_services.dart';
import '../../core/models/models.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/locked_feature.dart';
import '../../core/widgets/ui.dart';
import '../shell/shell.dart';

const _reviewQuery = r'''
query ManuscriptReview($bookId: ID!) {
  manuscriptReview(bookId: $bookId) {
    state failure outdated sharedWithPublishers finishedAt
    metrics { words chapters estimatedPages }
    report {
      summary strengths risks
      rubric { key score }
      consistencyIssues { chapterRefs note }
      genreSuggestions { name }
      audienceSuggestion { name }
    }
  }
}''';

const _rubric = {'PLOT': 'Kurgu', 'CHARACTER': 'Karakter', 'LANGUAGE': 'Dil', 'ORIGINALITY': 'Özgünlük', 'MARKET': 'Pazar uygunluğu'};
const _waiting = {
  'PENDING': 'Değerlendirme sırada. Hazır olunca bildirim alırsın.',
  'RUNNING': 'Metin okunuyor. Hazır olunca bildirim alırsın.',
  'WAITING_BUDGET': 'Bu ayki değerlendirme bütçesi doldu. İsteğin sırada bekliyor.',
};

/// The author's pre-assessment report, read-only. Requests, consent and sharing are on the website.
class ManuscriptReviewScreen extends StatelessWidget {
  const ManuscriptReviewScreen({super.key, required this.bookId});
  final String bookId;

  @override
  Widget build(BuildContext context) => PageScaffold(
    title: 'Ön Değerlendirme',
    body: Loader<Map<String, dynamic>>(
      loadingLabel: 'Ön değerlendirme yükleniyor…',
      errorTitle: 'Ön değerlendirme yüklenemedi',
      load: () async => jsonMap((await context.services.api.run(_reviewQuery, variables: {'bookId': bookId}))['manuscriptReview']) ?? {},
      builder: (context, review, state) {
        final locked = !(context.services.auth.user?.can('AUTHOR_MANUSCRIPT_REVIEW') ?? true);
        final report = jsonMap(review['report']), waiting = _waiting[review['state']];
        return RefreshIndicator(
          onRefresh: () => state.reload(silent: true),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (locked) ...[const LockedFeature(title: 'Yeni ön değerlendirme'), const SizedBox(height: 12)],
              if (review.isEmpty)
                locked
                    ? const SizedBox.shrink()
                    : const EmptyView(title: 'Henüz ön değerlendirme yok. Web sitesindeki yazı masasından isteyebilirsin.')
              else if (waiting != null)
                _Text(waiting)
              else if (report == null)
                _Text(
                  'Değerlendirme tamamlanamadı. ${jsonString(review['failure'])} Web sitesindeki yazı masasından yeniden deneyebilirsin.',
                ),
              if (report != null) ..._report(review, report),
            ],
          ),
        );
      },
    ),
  );

  List<Widget> _report(Map<String, dynamic> review, Map<String, dynamic> report) {
    final metrics = jsonMap(review['metrics']) ?? const {}, finished = DateTime.tryParse(jsonString(review['finishedAt']))?.toLocal();
    final genres = [for (final genre in jsonList(report['genreSuggestions'])) jsonString(genre['name'])];
    final audience = jsonString(jsonMap(report['audienceSuggestion'])?['name']);
    final issues = [
      for (final issue in jsonList(report['consistencyIssues']))
        if (issue['chapterRefs'] case final List<dynamic> refs when refs.isNotEmpty)
          'Bölüm ${refs.join(', ')}: ${jsonString(issue['note'])}'
        else
          jsonString(issue['note']),
    ];
    return [
      const _Text('Bu bir ön değerlendirmedir, yayın kararı değildir. Yapay zekâ hazırladı ve yanılabilir; kararı editör verir.'),
      if (jsonBool(review['outdated'])) const _Text('Bu rapor metnin önceki hâline ait.'),
      _Text(
        [
          if (finished != null) DateFormat('d MMMM y HH:mm', 'tr').format(finished),
          '${jsonInt(metrics['words'])} sözcük',
          '${jsonInt(metrics['chapters'])} bölüm',
          'yaklaşık ${jsonInt(metrics['estimatedPages'])} sayfa',
          jsonBool(review['sharedWithPublishers']) ? 'yayınevleriyle paylaşılıyor' : 'yayınevleri göremiyor',
        ].join(' · '),
      ),
      _Section('Özet', [jsonString(report['summary'])]),
      _Section('Puanlar', [
        for (final item in jsonList(report['rubric'])) '${_rubric[item['key']] ?? jsonString(item['key'])}: ${jsonInt(item['score'])}/5',
      ]),
      _Section('Güçlü yönler', [...?report['strengths'] as List<dynamic>?]),
      _Section('Geliştirilecek yönler', [...?report['risks'] as List<dynamic>?]),
      _Section('Tutarsızlıklar', issues),
      _Section('Öneriler', [if (genres.isNotEmpty) 'Tür: ${genres.join(', ')}', if (audience.isNotEmpty) 'Okur kitlesi: $audience']),
      const _Text('Puanların gerekçeleri ve bütün ölçüler web sitesinde.'),
    ];
  }
}

class _Text extends StatelessWidget {
  const _Text(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Text(text, style: sans(size: 13, color: BetikColors.graphite)),
  );
}

class _Section extends StatelessWidget {
  const _Section(this.title, this.lines);
  final String title;
  final List<dynamic> lines;

  @override
  Widget build(BuildContext context) => lines.isEmpty
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: PaperCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(title, style: serif(size: 16, weight: FontWeight.w700)),
                for (final line in lines)
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Text('$line', style: sans(size: 14)),
                  ),
              ],
            ),
          ),
        );
}
