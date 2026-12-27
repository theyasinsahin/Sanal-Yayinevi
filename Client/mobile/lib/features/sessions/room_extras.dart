import 'package:material_ui/material_ui.dart';

import '../../core/app_services.dart';
import '../../core/models/models.dart';
import '../../core/network/graphql_client.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/ui.dart';

const _eventFields = 'id title startsAt durationMinutes reminded reminderCount';

/// Rules, planned meetings and published notes of a room. Free for everyone
/// who can enter; planning and the other host tools are on the website.
class RoomExtras extends StatefulWidget {
  const RoomExtras({super.key, required this.sessionId, required this.isOpen, this.accessCode});
  final String sessionId;
  final bool isOpen;
  final String? accessCode;

  @override
  State<RoomExtras> createState() => _RoomExtrasState();
}

class _RoomExtrasState extends State<RoomExtras> {
  String _rules = '';
  List<Json> _coHosts = [], _events = [], _notes = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final data = await context.services.api.run(
        '''query RoomExtras(\$sessionId: ID!, \$accessCode: String) {
          getSession(sessionId: \$sessionId) { id rules coHosts { id username fullName } }
          sessionEvents(sessionId: \$sessionId, accessCode: \$accessCode) { $_eventFields }
          sessionNotes(sessionId: \$sessionId, accessCode: \$accessCode) { id text publishedAt event { id title } }
        }''',
        variables: {'sessionId': widget.sessionId, 'accessCode': widget.accessCode},
      );
      if (!mounted) return;
      final room = jsonMap(data['getSession']);
      setState(() {
        _rules = jsonString(room?['rules']);
        _coHosts = jsonList(room?['coHosts']);
        _events = jsonList(data['sessionEvents']);
        _notes = jsonList(data['sessionNotes']);
      });
    } catch (_) {
      // The conversation works without these.
    }
  }

  Future<void> _remind(Json event) async {
    if (!context.services.auth.isSignedIn) return showToast(context, 'Hatırlatma için giriş yapmalısın.');
    try {
      final data = await context.services.api.run(
        'mutation SetSessionEventReminder(\$id: ID!, \$on: Boolean!, \$accessCode: String) { setSessionEventReminder(id: \$id, on: \$on, accessCode: \$accessCode) { $_eventFields } }',
        variables: {'id': event['id'], 'on': !jsonBool(event['reminded']), 'accessCode': widget.accessCode},
      );
      final changed = jsonMap(data['setSessionEventReminder']);
      if (changed == null || !mounted) return;
      setState(() => _events = [for (final item in _events) item['id'] == changed['id'] ? changed : item]);
    } catch (error) {
      if (mounted) showError(context, error);
    }
  }

  Widget _meeting(Json event) {
    final start = parseApiDate(event['startsAt']), reminded = jsonBool(event['reminded']), count = jsonInt(event['reminderCount']);
    final ahead = widget.isOpen && (start?.isAfter(DateTime.now()) ?? false);
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(jsonString(event['title']), style: sans(size: 14, weight: FontWeight.w700)),
                Text(
                  '${formatDayMonthTime(start)} · ${jsonInt(event['durationMinutes'])} dk${count > 0 ? ' · $count hatırlatma' : ''}',
                  style: sans(size: 12.5, color: BetikColors.graphite),
                ),
              ],
            ),
          ),
          if (ahead) OutlinedButton(onPressed: () => _remind(event), child: Text(reminded ? 'HATIRLATMA KURULU' : 'HATIRLAT')),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final sections = <(String, List<Widget>)>[
      if (_rules.isNotEmpty) ('Oda kuralları', [Text(_rules, style: sans(size: 13.5))]),
      if (_coHosts.isNotEmpty)
        (
          'Ortak ev sahipleri',
          [
            Text(
              _coHosts.map((person) => jsonString(person['fullName'], jsonString(person['username']))).join(', '),
              style: sans(size: 13.5),
            ),
          ],
        ),
      if (_events.isNotEmpty) ('Oturumlar', [for (final event in _events) _meeting(event)]),
      if (_notes.isNotEmpty)
        (
          'Oturum notları',
          [
            for (final note in _notes)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      [
                        if (note['publishedAt'] == null) 'Taslak' else formatDayMonthTime(parseApiDate(note['publishedAt'])),
                        if (jsonMap(note['event']) != null) jsonString(jsonMap(note['event'])!['title']),
                      ].join(' · '),
                      style: sans(size: 12, color: BetikColors.ashGray),
                    ),
                    Text(jsonString(note['text']), style: sans(size: 13.5)),
                  ],
                ),
              ),
          ],
        ),
    ];
    if (sections.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (title, children) in sections)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: PaperCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: serif(size: 16, weight: FontWeight.w700)),
                    const SizedBox(height: 4),
                    ...children,
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
