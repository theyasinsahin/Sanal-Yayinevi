import 'package:material_ui/material_ui.dart';

import '../app_services.dart';
import '../models/models.dart';
import '../network/api_error.dart';
import '../network/graphql_client.dart';
import '../theme/app_theme.dart';
import 'ui.dart';

const _targetLabels = {
  'COMMENT': 'Yorum',
  'PARAGRAPH_COMMENT': 'Paragraf yorumu',
  'QUOTE': 'Alıntı',
  'QUOTE_COMMENT': 'Alıntı yorumu',
  'SESSION_ENTRY': 'Oda yazısı',
  'CHAPTER': 'Bölüm',
  'PROFILE': 'Profil',
  'MESSAGE': 'Mesaj',
};

const reportReasons = {
  'SPAM': 'İstenmeyen içerik veya reklam',
  'HARASSMENT': 'Hakaret, taciz veya zorbalık',
  'HATE': 'Nefret söylemi',
  'SEXUAL': 'Cinsel içerik',
  'VIOLENCE': 'Şiddet veya tehdit',
  'PERSONAL_INFO': 'Kişisel bilgi paylaşımı',
  'MINOR_SAFETY': 'Çocuk güvenliği',
  'COPYRIGHT': 'Telif hakkı ihlali',
  'OTHER': 'Başka bir neden',
};

/// Opens the report form for one content; guests get the sign-up prompt.
void showReportDialog(BuildContext context, {required String type, required String id}) {
  if (!requireMember(context, 'report')) return;
  showDialog<void>(
    context: context,
    builder: (_) => _ReportDialog(type: type, id: id, host: context),
  );
}

class _ReportDialog extends StatefulWidget {
  const _ReportDialog({required this.type, required this.id, required this.host});
  final String type;
  final String id;

  /// The screen under the dialog, which shows the result.
  final BuildContext host;

  @override
  State<_ReportDialog> createState() => _ReportDialogState();
}

class _ReportDialogState extends State<_ReportDialog> {
  final _note = TextEditingController();
  String? _reason;
  String? _error;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_reason == null) return setState(() => _error = 'Lütfen bir neden seç.');
    setState(() => _error = null);
    try {
      final data = await widget.host.services.api.run(
        r'mutation ReportContent($targetType: ModerationTarget!, $targetId: ID!, $reason: ReportReason!, $note: String) { reportContent(targetType: $targetType, targetId: $targetId, reason: $reason, note: $note) { alreadyReported } }',
        variables: {'targetType': widget.type, 'targetId': widget.id, 'reason': _reason, 'note': _note.text.trim()},
      );
      if (!mounted) return;
      Navigator.of(context).pop();
      if (!widget.host.mounted) return;
      final repeated = jsonMap(data['reportContent'])?['alreadyReported'] == true;
      showToast(
        widget.host,
        repeated ? 'Bunu daha önce bildirmiştin; incelememiz sürüyor.' : 'Teşekkürler, bildirimin ekibimize ulaştı.',
        type: ToastType.success,
      );
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text('${_targetLabels[widget.type]} için şikayet'),
    scrollable: true,
    content: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          widget.type == 'MESSAGE'
              ? 'Bu mesajı ekibimiz okuyacak. Konuşmanın geri kalanı incelenmez.'
              : 'Bildirimini ekibimiz inceleyecek. Kim olduğun içeriğin sahibine söylenmez.',
          style: sans(size: 13.5, height: 1.45),
        ),
        const SizedBox(height: 14),
        DropdownButtonFormField<String>(
          initialValue: _reason,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Neden'),
          items: [
            for (final MapEntry(:key, :value) in reportReasons.entries)
              DropdownMenuItem(
                value: key,
                child: Text(value, overflow: TextOverflow.ellipsis),
              ),
          ],
          onChanged: (value) => setState(() => _reason = value),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _note,
          maxLength: 500,
          minLines: 2,
          maxLines: 4,
          decoration: const InputDecoration(labelText: 'Açıklama (isteğe bağlı)'),
        ),
        if (_error != null) Text(_error!, style: sans(size: 13, color: BetikColors.danger)),
      ],
    ),
    actions: [
      TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Vazgeç')),
      BusyButton(onPressed: _send, label: 'Şikayeti gönder'),
    ],
  );
}

/// Small "Şikayet et" icon, absent on the viewer's own content.
class ReportButton extends StatelessWidget {
  const ReportButton({super.key, required this.type, required this.id, this.ownerId, this.color = BetikColors.ashGray});
  final String type;
  final String id;
  final String? ownerId;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final me = context.services.auth.userId;
    if (me != null && me == ownerId) return const SizedBox.shrink();
    return IconButton(
      tooltip: 'Şikayet et',
      iconSize: 18,
      visualDensity: VisualDensity.compact,
      icon: Icon(Icons.outlined_flag, color: color),
      onPressed: () => showReportDialog(context, type: type, id: id),
    );
  }
}

/// Marks a text that waits for a moderator; only its writer still sees it.
class ReviewNote extends StatelessWidget {
  const ReviewNote({super.key, required this.visible, this.color = BetikColors.rust});
  final bool visible;
  final Color color;

  @override
  Widget build(BuildContext context) => visible
      ? Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Text('İncelemede · şimdilik yalnız sen görüyorsun', style: sans(size: 12, color: color)),
        )
      : const SizedBox.shrink();
}

/// Runs a mutation that publishes text. When the server finds a phone number,
/// an address and the like it asks the writer; "hide" sends the request again
/// with `maskPersonalInfo`, "edit" throws the server's explanation.
Future<Json> runPublishing(BuildContext context, String document, {required Json variables}) async {
  final api = context.services.api;
  try {
    return await api.run(document, variables: variables);
  } on ApiException catch (error) {
    if (error.code != 'PERSONAL_INFO_CONFIRM' || !context.mounted) rethrow;
    final hide = await confirm(
      context,
      error.message,
      title: 'Kişisel bilgi paylaşmak üzeresin',
      cancelLabel: 'Metni düzenle',
      confirmLabel: 'Gizleyerek yayımla',
    );
    if (!hide) rethrow;
    final input = variables['input'];
    return api.run(
      document,
      variables: input is Map
          ? {
              ...variables,
              'input': {...input, 'maskPersonalInfo': true},
            }
          : {...variables, 'maskPersonalInfo': true},
    );
  }
}
