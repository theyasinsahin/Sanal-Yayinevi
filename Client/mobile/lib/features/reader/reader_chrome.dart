import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

/// Lets the reader notice when another page covers it, so the system bars
/// come back for that page and are hidden again when the reader returns.
final RouteObserver<PageRoute<dynamic>> readerRouteObserver = RouteObserver<PageRoute<dynamic>>();

const MethodChannel _chromeChannel = MethodChannel('betik/reader_chrome');

/// Fullscreen reading: hides the system bars (Android: status + navigation
/// bar, reachable again with an edge swipe; iOS: status bar and the home
/// indicator) or restores them.
Future<void> setReaderFullscreen(bool on) async {
  final ios = defaultTargetPlatform == TargetPlatform.iOS;
  if (on) {
    // iOS only knows overlays: no overlay at all hides the status bar.
    await SystemChrome.setEnabledSystemUIMode(
      ios ? SystemUiMode.manual : SystemUiMode.immersiveSticky,
      overlays: ios ? const <SystemUiOverlay>[] : null,
    );
  } else {
    await SystemChrome.setEnabledSystemUIMode(SystemUiMode.manual, overlays: SystemUiOverlay.values);
  }
  if (ios) {
    try {
      await _chromeChannel.invokeMethod<void>('setHomeIndicatorHidden', on);
    } on PlatformException {
      // The home indicator stays visible; reading still works.
    } on MissingPluginException {
      // Older native shell without the channel.
    }
  }
}

/// Tells [ReaderTapZone]s what a tap on the reading text does. `onTap` is
/// null unless the reader is fullscreen.
class ReaderChromeScope extends InheritedWidget {
  const ReaderChromeScope({super.key, required this.onTap, required this.hasSelection, required super.child});

  final VoidCallback? onTap;

  /// True while some reader text is selected: that tap belongs to the selection.
  final bool Function() hasSelection;

  static ReaderChromeScope? maybeOf(BuildContext context) => context.dependOnInheritedWidgetOfExactType<ReaderChromeScope>();

  @override
  bool updateShouldNotify(ReaderChromeScope oldWidget) => (onTap == null) != (oldWidget.onTap == null);
}

/// Wraps reading text: a short, still tap on it shows or hides the
/// fullscreen toolbar. Buttons, panels and everything else outside the zone
/// keep their own taps, and drags (scrolling, selecting) and long presses
/// never count. A raw pointer listener is used because the selectable text
/// consumes taps in the gesture arena.
class ReaderTapZone extends StatefulWidget {
  const ReaderTapZone({super.key, required this.child});

  final Widget child;

  /// Largest movement (logical px) and press time of a tap.
  static const double maxMovement = 10;
  static const Duration maxDuration = Duration(milliseconds: 500);

  @override
  State<ReaderTapZone> createState() => _ReaderTapZoneState();
}

class _ReaderTapZoneState extends State<ReaderTapZone> {
  int? _pointer;
  Offset _start = Offset.zero;
  Duration _startTime = Duration.zero;
  bool _selectionAtStart = false;

  void _down(PointerDownEvent event) {
    final scope = ReaderChromeScope.maybeOf(context);
    if (scope?.onTap == null || _pointer != null) return;
    _pointer = event.pointer;
    _start = event.position;
    _startTime = event.timeStamp;
    _selectionAtStart = scope!.hasSelection();
  }

  void _up(PointerUpEvent event) {
    if (event.pointer != _pointer) return;
    _pointer = null;
    final scope = ReaderChromeScope.maybeOf(context);
    final quick = event.timeStamp - _startTime <= ReaderTapZone.maxDuration;
    final still = (event.position - _start).distance <= ReaderTapZone.maxMovement;
    if (quick && still && !_selectionAtStart) scope?.onTap?.call();
  }

  @override
  Widget build(BuildContext context) => Listener(
    behavior: HitTestBehavior.translucent,
    onPointerDown: _down,
    onPointerUp: _up,
    onPointerCancel: (event) {
      if (event.pointer == _pointer) _pointer = null;
    },
    child: widget.child,
  );
}
