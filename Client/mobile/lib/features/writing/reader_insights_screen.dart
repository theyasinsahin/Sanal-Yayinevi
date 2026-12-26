import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/app_services.dart';
import '../../core/models/models.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/locked_feature.dart';
import '../../core/widgets/ui.dart';
import '../shell/shell.dart';

const _insightsQuery = r'''
query BookReaderInsights($bookId: ID!) {
  bookReaderInsights(bookId: $bookId) {
    minReaders readers generatedAt
    summary { themes praise criticism commentCount }
    chapters {
      chapterId order title enoughData readers lossRate medianSeconds skimmed
      activity { commentCount quoteCount }
      summary { themes praise criticism commentCount }
    }
  }
}''';

String _duration(int seconds) => seconds < 60
    ? '$seconds sn'
    : seconds < 3600
    ? '${(seconds / 60).round()} dk'
    : '${seconds ~/ 3600} sa ${(seconds % 3600 / 60).round()} dk';

/// Reader totals of one book for its author. The paragraph map and the full comment summary are on the website.
class ReaderInsightsScreen extends StatelessWidget {
  const ReaderInsightsScreen({super.key, required this.bookId});
  final String bookId;

  @override
  Widget build(BuildContext context) => PageScaffold(
    title: 'Okur Analizi',
    body: Loader<Map<String, dynamic>>(
      loadingLabel: 'Okur analizi yükleniyor…',
      errorBuilder: (context, error, retry) => error is ApiException && error.isLocked
          ? const Padding(
              padding: EdgeInsets.all(16),
              child: LockedFeature(title: 'Okur Analizi'),
            )
          : ErrorView.of(error, onRetry: retry, title: 'Okur analizi yüklenemedi'),
      load: () async =>
          jsonMap((await context.services.api.run(_insightsQuery, variables: {'bookId': bookId}))['bookReaderInsights']) ?? {},
      builder: (context, data, state) {
        final chapters = jsonList(data['chapters']), least = jsonInt(data['minReaders'], 5);
        final updated = DateTime.tryParse(jsonString(data['generatedAt']))?.toLocal();
        final most = chapters.fold(1, (value, chapter) => jsonInt(chapter['readers']) > value ? jsonInt(chapter['readers']) : value);
        return RefreshIndicator(
          onRefresh: () => state.reload(silent: true),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                data['readers'] == null
                    ? 'Kitabın ölçülen okuru henüz $least kişiden az.'
                    : 'Kitabını okuma süresi ölçülen ${data['readers']} okur açtı.',
                style: serif(size: 17, weight: FontWeight.w700),
              ),
              const SizedBox(height: 6),
              Text(
                'Yalnızca toplamlar gösterilir. $least okurdan az olan bölümlerin sayıları gizlidir. '
                'Paragraflara ilgi ve ayrıntılı yorum özeti web sitesinde.'
                '${updated == null ? '' : ' Son güncelleme: ${DateFormat('d MMMM y HH:mm', 'tr').format(updated)}'}',
                style: sans(size: 13, color: BetikColors.graphite),
              ),
              const SizedBox(height: 16),
              if (chapters.isEmpty) const EmptyView(title: 'Okurlara açık bölüm yok.'),
              for (final chapter in chapters) ...[_ChapterCard(chapter, most: most, least: least), const SizedBox(height: 10)],
              if (jsonMap(data['summary']) case final summary?) PaperCard(child: _Summary('Kitap sayfasındaki yorumlar', summary)),
            ],
          ),
        );
      },
    ),
  );
}

class _ChapterCard extends StatelessWidget {
  const _ChapterCard(this.chapter, {required this.most, required this.least});
  final Map<String, dynamic> chapter;
  final int most;
  final int least;

  @override
  Widget build(BuildContext context) {
    final activity = jsonMap(chapter['activity']) ?? const {}, readers = jsonInt(chapter['readers']);
    final facts = [
      '$readers okur',
      if (chapter['lossRate'] != null) 'kayıp %${(jsonDouble(chapter['lossRate']) * 100).round()}',
      'ortanca ${_duration(jsonInt(chapter['medianSeconds']))}',
      '${jsonInt(activity['commentCount'])} yorum',
      '${jsonInt(activity['quoteCount'])} alıntı',
    ];
    return PaperCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('${chapter['order']}. ${jsonString(chapter['title'])}', style: serif(size: 15, weight: FontWeight.w700)),
          const SizedBox(height: 6),
          if (!jsonBool(chapter['enoughData']))
            Text('Yeterli veri yok ($least okurdan az)', style: sans(size: 13, color: BetikColors.ashGray))
          else ...[
            ExcludeSemantics(
              child: LinearProgressIndicator(
                value: readers / most,
                minHeight: 8,
                color: BetikColors.bookmark,
                backgroundColor: BetikColors.agedPaper,
              ),
            ),
            const SizedBox(height: 6),
            Text(facts.join(' · '), style: sans(size: 13)),
            if (jsonBool(chapter['skimmed']))
              Text(
                'Hızlı geçilmiş görünüyor',
                style: sans(size: 13, weight: FontWeight.w700, color: BetikColors.rust),
              ),
            if (jsonMap(chapter['summary']) case final summary?) ...[const Divider(height: 24), _Summary('Yorumların özeti', summary)],
          ],
        ],
      ),
    );
  }
}

class _Summary extends StatelessWidget {
  const _Summary(this.title, this.summary);
  final String title;
  final Map<String, dynamic> summary;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(title, style: sans(size: 14, weight: FontWeight.w700)),
      Text(
        'Yapay zekâ özeti, yanılabilir. ${jsonInt(summary['commentCount'])} yorumdan.',
        style: sans(size: 12, color: BetikColors.ashGray),
      ),
      for (final (label, key) in const [('Konuşulanlar', 'themes'), ('Beğenilenler', 'praise'), ('Eleştiriler', 'criticism')])
        if (summary[key] case final List<dynamic> items when items.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text('$label: ${items.join('; ')}', style: sans(size: 13)),
          ),
    ],
  );
}
