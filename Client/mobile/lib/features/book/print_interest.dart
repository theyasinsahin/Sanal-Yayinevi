import 'package:material_ui/material_ui.dart';

import '../../core/app_services.dart';
import '../../core/models/models.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/ui.dart';

const _fields = 'id printInterest { count mine }';

/// "Bu kitabın basılmasını istiyorum": interest without any obligation, never a sale. The
/// server answers with null for books that cannot have it.
class PrintInterestCard extends StatefulWidget {
  const PrintInterestCard({super.key, required this.bookId, required this.isAuthor});
  final String bookId;
  final bool isAuthor;

  @override
  State<PrintInterestCard> createState() => _PrintInterestCardState();
}

class _PrintInterestCardState extends State<PrintInterestCard> {
  Map<String, dynamic>? _interest;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final data = await context.services.api.run(
        'query BookPrintInterest(\$bookId: ID!) { getBookById(id: \$bookId) { $_fields } }',
        variables: {'bookId': widget.bookId},
      );
      if (mounted) setState(() => _interest = jsonMap(jsonMap(data['getBookById'])?['printInterest']));
    } catch (_) {
      // The page works without this number.
    }
  }

  Future<void> _toggle() async {
    if (!requireMember(context, 'interest', data: {'bookId': widget.bookId})) return;
    try {
      final data = await context.services.api.run(
        'mutation SetPrintInterest(\$bookId: ID!, \$interested: Boolean!) { setPrintInterest(bookId: \$bookId, interested: \$interested) { $_fields } }',
        variables: {'bookId': widget.bookId, 'interested': !jsonBool(_interest?['mine'])},
      );
      if (mounted) setState(() => _interest = jsonMap(jsonMap(data['setPrintInterest'])?['printInterest']));
    } catch (error) {
      if (mounted) showError(context, error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final interest = _interest;
    if (interest == null) return const SizedBox.shrink();
    final count = jsonInt(interest['count']), mine = jsonBool(interest['mine']);
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: PaperCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Bu kitabın basılmasını istiyorum', style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 6),
            Text(
              [
                if (count > 0) '${formatExactCount(count)} okur basılı kitabı görmek istiyor.',
                'Bu ücretsiz ilgi bildirimi ödeme veya teslimat hakkı oluşturmaz.',
              ].join(' '),
              style: sans(size: 13, color: BetikColors.graphite),
            ),
            if (!widget.isAuthor) ...[
              const SizedBox(height: 10),
              BusyButton(
                label: mine ? 'Basım ilgimi geri çek' : 'Basılmasını istiyorum',
                outlined: mine,
                onPressed: _toggle,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
