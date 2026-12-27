import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/app_services.dart';
import '../../core/models/models.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/ui.dart';
import '../shell/shell.dart';

const _offerNames = {
  'SENT': 'Yeni',
  'VIEWED': 'Görüldü',
  'ACCEPTED_FOR_TALKS': 'Görüşme kabul edildi',
  'DECLINED': 'Reddedildi',
  'EXPIRED': 'Süresi doldu',
  'WITHDRAWN': 'Geri çekildi',
};
const _requestNames = {
  'SENT': 'Gönderildi',
  'VIEWED': 'Görüldü',
  'REPLIED': 'Yanıtlandı',
  'DECLINED': 'Reddedildi',
  'CONTACT_SHARED': 'İletişim paylaşıldı',
  'CLOSED': 'Kapandı',
};
const _dealNames = {'TRADITIONAL': 'Yayınevi masrafı üstlenir', 'CO_PUBLISHING': 'Ortak yayın', 'AUTHOR_FUNDED': 'Yazar masrafa katılır'};

const _listQuery = r'''
query AuthorOffersAndRequests($bookId: ID!) {
  myPublisherOffers(bookId: $bookId) { items { id status dealType createdAt validUntil publisher { name } } }
  myOfferRequests(bookId: $bookId) { items { id status createdAt respondBy publisher { name } } }
}''';

String _day(Object? value) => formatLongDate(DateTime.tryParse(jsonString(value)));

/// Offers a book has received (free for every author) and requests that were
/// sent. New requests and the calculator are on the website.
class PublisherOffersScreen extends StatelessWidget {
  const PublisherOffersScreen({super.key, required this.bookId});
  final String bookId;

  @override
  Widget build(BuildContext context) => PageScaffold(
    title: 'Yayınevi',
    body: Loader<Map<String, dynamic>>(
      loadingLabel: 'Teklifler yükleniyor…',
      errorTitle: 'Teklifler yüklenemedi',
      errorBuilder: (context, error, retry) => error is ApiException && error.code == 'FEATURE_DISABLED'
          ? const EmptyView(title: 'Yayınevi teklifleri henüz açılmadı.')
          : ErrorView(title: 'Teklifler yüklenemedi', message: errorMessage(error), onRetry: retry),
      load: () => context.services.api.run(_listQuery, variables: {'bookId': bookId}),
      builder: (context, data, state) {
        final offers = jsonList(jsonMap(data['myPublisherOffers'])?['items']);
        final requests = jsonList(jsonMap(data['myOfferRequests'])?['items']);
        Widget row(Map<String, dynamic> item, {required bool offer}) => Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: PaperCard(
            onTap: () async {
              await context.push(
                '/dashboard/$bookId/publishing/${offer ? 'offer' : 'request'}/${Uri.encodeComponent(jsonString(item['id']))}',
              );
              await state.reload(silent: true);
            },
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(jsonString(jsonMap(item['publisher'])?['name']), style: serif(size: 16, weight: FontWeight.w700)),
                const SizedBox(height: 4),
                Text(
                  [
                    (offer ? _offerNames : _requestNames)[item['status']] ?? '',
                    if (offer) _dealNames[item['dealType']] ?? '',
                    _day(item['createdAt']),
                  ].join(' · '),
                  style: sans(size: 13, color: BetikColors.graphite),
                ),
              ],
            ),
          ),
        );
        return RefreshIndicator(
          onRefresh: () => state.reload(silent: true),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text('Gelen teklifler', style: serif(size: 18, weight: FontWeight.w700)),
              const _Note('Teklif almak ve yanıtlamak ücretsizdir. Kabul etmek yalnızca görüşme açar, hiçbir şey imzalamış olmazsın.'),
              if (offers.isEmpty) const _Note('Henüz teklif gelmedi.'),
              for (final item in offers) row(item, offer: true),
              if (requests.isNotEmpty) ...[
                const SizedBox(height: 12),
                Text('Gönderdiğin talepler', style: serif(size: 18, weight: FontWeight.w700)),
                const SizedBox(height: 10),
                for (final item in requests) row(item, offer: false),
              ],
            ],
          ),
        );
      },
    ),
  );
}

const _messages = r'offerMessages(parentType: $type, parentId: $id) { items { id side mine text createdAt } }';

/// One offer or request with its messages.
class OfferDetailScreen extends StatefulWidget {
  const OfferDetailScreen({super.key, required this.id, required this.isOffer});
  final String id;
  final bool isOffer;

  @override
  State<OfferDetailScreen> createState() => _OfferDetailScreenState();
}

class _OfferDetailScreenState extends State<OfferDetailScreen> {
  final _text = TextEditingController();
  String get _type => widget.isOffer ? 'OFFER' : 'REQUEST';

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<Map<String, dynamic>> _load() async {
    final api = context.services.api;
    final record = widget.isOffer
        ? (await api.run(
            r'mutation OpenPublisherOffer($id: ID!) { openPublisherOffer(id: $id) { id status open dealType validUntil publisher { name } terms { royaltyPercent advance printRun rightsYears ebookRights notes } deal { state } } }',
            variables: {'id': widget.id},
          ))['openPublisherOffer']
        : (await api.run(
            r'query MyOfferRequest($id: ID!) { myOfferRequest(id: $id) { id status open respondBy publisher { name } estimate { totalMinor priceTableDate } deal { state } } }',
            variables: {'id': widget.id},
          ))['myOfferRequest'];
    final talk = await api.run(
      'query OfferMessages(\$type: OfferThreadType!, \$id: ID!) { $_messages }',
      variables: {'type': _type, 'id': widget.id},
    );
    return {'record': record, 'messages': jsonMap(talk['offerMessages'])?['items']};
  }

  Future<void> _run(LoaderState<Map<String, dynamic>> state, Future<void> Function() action) async {
    try {
      await action();
      await state.reload(silent: true);
    } catch (error) {
      if (mounted) showError(context, error);
    }
  }

  Future<void> _respond(LoaderState<Map<String, dynamic>> state, bool accept) async {
    final sure = await confirm(
      context,
      accept
          ? 'Kabul etmek sözleşme imzalamak değildir. Yalnızca yayıneviyle mesajlaşma açılır, hakların sende kalır.'
          : 'Yayınevi teklifinin kabul edilmediğini görür.',
      title: accept ? 'Görüşmeyi kabul et' : 'Teklifi reddet',
      confirmLabel: accept ? 'Kabul et' : 'Reddet',
      destructive: !accept,
    );
    if (!sure || !mounted) return;
    await _run(
      state,
      () => context.services.api.run(
        r'mutation RespondToOffer($id: ID!, $accept: Boolean!) { respondToOffer(id: $id, accept: $accept) { id status } }',
        variables: {'id': widget.id, 'accept': accept},
      ),
    );
  }

  Future<void> _send(LoaderState<Map<String, dynamic>> state) async {
    final text = _text.text.trim();
    if (text.isEmpty) return;
    await _run(state, () async {
      await context.services.api.run(
        r'mutation SendOfferMessage($type: OfferThreadType!, $id: ID!, $text: String!) { sendOfferMessage(parentType: $type, parentId: $id, text: $text) { id } }',
        variables: {'type': _type, 'id': widget.id, 'text': text},
      );
      _text.clear();
    });
  }

  @override
  Widget build(BuildContext context) => PageScaffold(
    title: widget.isOffer ? 'Yayınevi teklifi' : 'Teklif talebi',
    body: Loader<Map<String, dynamic>>(
      loadingLabel: 'Yükleniyor…',
      errorTitle: 'Kayıt açılamadı',
      load: _load,
      builder: (context, data, state) {
        final record = jsonMap(data['record']) ?? const {}, terms = jsonMap(record['terms']), estimate = jsonMap(record['estimate']);
        final messages = jsonList(data['messages']).reversed.toList();
        final status = jsonString(record['status']), open = jsonBool(record['open']);
        final pending = widget.isOffer && open && (status == 'SENT' || status == 'VIEWED');
        final talking = open && (!widget.isOffer || status == 'ACCEPTED_FOR_TALKS');
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            PaperCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(jsonString(jsonMap(record['publisher'])?['name']), style: serif(size: 20, weight: FontWeight.w700)),
                  const SizedBox(height: 6),
                  Text((widget.isOffer ? _offerNames : _requestNames)[status] ?? '', style: sans(size: 14, weight: FontWeight.w600)),
                  if (terms != null) ...[
                    const SizedBox(height: 8),
                    for (final line in [
                      _dealNames[record['dealType']] ?? '',
                      'Telif oranı: %${jsonString('${terms['royaltyPercent']}').replaceAll('.', ',').replaceAll(RegExp(r',0$'), '')}',
                      'Avans: ${jsonBool(terms['advance']) ? 'var' : 'yok'}',
                      'Tahmini baskı adedi: ${formatExactCount(terms['printRun'])}',
                      'Hak süresi: ${jsonInt(terms['rightsYears'])} yıl',
                      'E-kitap hakkı: ${jsonBool(terms['ebookRights']) ? 'isteniyor' : 'istenmiyor'}',
                      'Geçerlilik: ${_day(record['validUntil'])}',
                      if (jsonString(terms['notes']).isNotEmpty) jsonString(terms['notes']),
                    ])
                      Padding(
                        padding: const EdgeInsets.only(top: 3),
                        child: Text(line, style: sans(size: 14)),
                      ),
                  ],
                  if (estimate != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      'Baskı maliyeti: ${formatMoney(estimate['totalMinor'])} (tahmini, bağlayıcı değil). Fiyat tablosu ${_day(estimate['priceTableDate'])} tarihli.',
                      style: sans(size: 14),
                    ),
                  ],
                  if (record['respondBy'] != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text('Yanıt için son gün: ${_day(record['respondBy'])}', style: sans(size: 14)),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            const _Note(
              'Betik sözleşmenin tarafı değildir. Burada verdiğin yanıt hiçbir hakkını devretmez. İletişim bilgini paylaşmak ve imzalanan sözleşmeyi onaylamak için web sitesini kullan.',
            ),
            if (jsonString(jsonMap(record['deal'])?['state']) == 'REPORTED')
              const _Note('Yayınevi sözleşme imzalandığını bildirdi. Doğruysa web sitesinden onayla.'),
            if (pending) ...[
              BusyButton(label: 'Görüşmeyi kabul et', expand: true, onPressed: () => _respond(state, true)),
              const SizedBox(height: 8),
              BusyButton(label: 'Reddet', expand: true, outlined: true, onPressed: () => _respond(state, false)),
            ],
            if (talking || messages.isNotEmpty) ...[
              const SizedBox(height: 12),
              Text('Mesajlar', style: serif(size: 18, weight: FontWeight.w700)),
              const SizedBox(height: 8),
              if (messages.isEmpty) const _Note('Henüz mesaj yok.'),
              for (final message in messages)
                Align(
                  alignment: jsonBool(message['mine']) ? Alignment.centerRight : Alignment.centerLeft,
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: PaperCard(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${jsonBool(message['mine']) ? 'Sen' : 'Yayınevi'} · ${formatDayMonthTime(DateTime.tryParse(jsonString(message['createdAt'])))}',
                            style: sans(size: 12, color: BetikColors.graphite),
                          ),
                          const SizedBox(height: 4),
                          Text(jsonString(message['text']), style: sans(size: 14)),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
            if (talking) ...[
              LabeledField(
                label: 'Mesajın',
                child: TextField(controller: _text, minLines: 2, maxLines: 5, maxLength: 4000),
              ),
              BusyButton(label: 'Gönder', onPressed: () => _send(state)),
            ],
          ],
        );
      },
    ),
  );
}

class _Note extends StatelessWidget {
  const _Note(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 4, bottom: 12),
    child: Text(text, style: sans(size: 13, color: BetikColors.graphite)),
  );
}
