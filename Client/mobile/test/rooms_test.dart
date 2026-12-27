import 'package:betik/features/sessions/room_extras.dart';
import 'package:betik/features/sessions/session_detail_screen.dart';
import 'package:betik/features/sessions/sessions_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';

import 'support/fake_backend.dart';

const _access = {
  'status': 'NONE',
  'reason': '',
  'reviewNote': '',
  'revision': 0,
  'user': {'id': 'me', 'username': 'okur'},
};
FakeAnswer _allowance(Map<String, dynamic> changes) =>
    (_) => {
      'data': {
        'mySessionCreationAccess': _access,
        'sessionAllowance': {
          'canOpen': true,
          'closed': false,
          'types': ['OPEN'],
          'nextAt': null,
          ...changes,
        },
      },
    };
Map<String, dynamic> _event({bool reminded = false}) => {
  'id': 'e1',
  'title': 'İlk buluşma',
  'startsAt': DateTime.now().add(const Duration(days: 1)).toUtc().toIso8601String(),
  'durationMinutes': 60,
  'reminded': reminded,
  'reminderCount': reminded ? 1 : 0,
};
Map<String, dynamic> _extras() => {
  'data': {
    'getSession': {
      'id': 's1',
      'rules': 'Saygılı ol.',
      'coHosts': [
        {'id': 'u2', 'username': 'ela', 'fullName': 'Ela Ak'},
      ],
    },
    'sessionEvents': [_event()],
    'sessionNotes': [
      {'id': 'n1', 'text': 'Üç bölüm konuştuk.', 'publishedAt': '2026-12-20T18:00:00Z', 'event': null},
    ],
  },
};

void main() {
  setUpAll(() => initializeDateFormatting('tr'));

  testWidgets('a visitor reads the rules and notes and asks for a reminder', (tester) async {
    final backend = FakeBackend({
      'RoomExtras': (_) => _extras(),
      'SetSessionEventReminder': (_) => {
        'data': {'setSessionEventReminder': _event(reminded: true)},
      },
    });
    await openWidget(tester, backend, const SingleChildScrollView(child: RoomExtras(sessionId: 's1', isOpen: true)));
    for (final text in ['Saygılı ol.', 'Ela Ak', 'Üç bölüm konuştuk.']) {
      expect(find.text(text), findsOneWidget);
    }
    await tester.tap(find.text('HATIRLAT'));
    await tester.pumpAndSettle();
    expect(backend.of('SetSessionEventReminder').single.variables, {'id': 'e1', 'on': true, 'accessCode': null});
    expect(find.text('HATIRLATMA KURULU'), findsOneWidget);
  });

  testWidgets('a co-host enters a private room without the code and takes out texts, not the owner’s', (tester) async {
    Map<String, dynamic> entry(String id, String person) => {
      'id': id,
      'sessionId': 's1',
      'content': 'Yazı $id',
      'likedBy': <String>[],
      'likeCount': 0,
      'createdAt': '2026-12-20T18:00:00Z',
      'user': {'id': person, 'username': person},
    };
    final backend = FakeBackend({
      'GetSession': (_) => {
        'data': {
          'getSession': {
            'id': 's1',
            'title': 'Kapalı oda',
            'type': 'PRIVATE',
            'isActive': true,
            'viewerRole': 'COHOST',
            'createdBy': {'id': 'owner', 'username': 'owner'},
          },
        },
      },
      'GetSessionEntries': (_) => {
        'data': {
          'getSessionEntries': [entry('a', 'owner'), entry('b', 'baska')],
        },
      },
    });
    await openWidget(tester, backend, const SizedBox(height: 880, child: SessionDetailScreen(sessionId: 's1')));
    expect(find.text('🔒 Özel Oturum'), findsNothing);
    await tester.drag(find.byType(ListView).first, const Offset(0, -400));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Seçenekler'), findsOneWidget);
    await tester.tap(find.byTooltip('Seçenekler'));
    await tester.pumpAndSettle();
    expect(find.text('Odadan Kaldır'), findsOneWidget);
  });

  testWidgets('a used monthly right says when the next one starts, without selling anything', (tester) async {
    final backend = FakeBackend({
      'MySessionAccess': _allowance({'canOpen': false, 'nextAt': '2027-01-15T09:00:00Z'}),
    });
    await openWidget(tester, backend, SessionAccessPanel(onCreated: () {}));
    expect(find.textContaining('Yeni hakkın 15 Ocak 2027 günü açılır'), findsOneWidget);
    expect(find.textContaining('paket'), findsNothing);
  });

  testWidgets('without the right only public rooms can be chosen', (tester) async {
    final backend = FakeBackend({'MySessionAccess': _allowance({})});
    await openWidget(tester, backend, SessionAccessPanel(onCreated: () {}));
    await tester.tap(find.text('OTURUM AÇ'));
    await tester.pumpAndSettle();
    expect(find.text('Takipçilere özel ve kodlu oturumlar hesabında açık değil.'), findsOneWidget);
    final buttons = tester.widget<SegmentedButton<String>>(find.byType(SegmentedButton<String>));
    expect([for (final segment in buttons.segments) segment.enabled], [true, false, false]);
  });
}
