import Flutter
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    if let registrar = engineBridge.pluginRegistry.registrar(forPlugin: "BetikPlatformConfig") {
      BetikPlatformConfig.register(with: registrar.messenger())
      BetikReaderChrome.register(with: registrar.messenger())
    }
  }
}

/// Read-only build facts for Dart. Google sign-in uses it to check that the
/// reversed iOS client id is a registered URL scheme before calling the
/// GoogleSignIn SDK, which raises an uncatchable exception (app crash)
/// when the scheme is missing.
enum BetikPlatformConfig {
  static func register(with messenger: FlutterBinaryMessenger) {
    let channel = FlutterMethodChannel(name: "betik/platform_config", binaryMessenger: messenger)
    channel.setMethodCallHandler { call, result in
      switch call.method {
      case "urlSchemes":
        let types = Bundle.main.object(forInfoDictionaryKey: "CFBundleURLTypes") as? [[String: Any]] ?? []
        result(types.flatMap { $0["CFBundleURLSchemes"] as? [String] ?? [] }.filter { !$0.isEmpty })
      default:
        result(FlutterMethodNotImplemented)
      }
    }
  }
}

/// The app's Flutter view controller (Main.storyboard). It can hide the home
/// indicator while the reader is fullscreen: iOS only reads that preference
/// from the view controller, so Dart asks for it over `betik/reader_chrome`.
@objc(BetikFlutterViewController)
final class BetikFlutterViewController: FlutterViewController {
  static weak var current: BetikFlutterViewController?

  var homeIndicatorHidden = false {
    didSet { setNeedsUpdateOfHomeIndicatorAutoHidden() }
  }

  override var prefersHomeIndicatorAutoHidden: Bool { homeIndicatorHidden }

  override func viewDidLoad() {
    super.viewDidLoad()
    BetikFlutterViewController.current = self
  }
}

/// Fullscreen reading: `setHomeIndicatorHidden(Bool)` hides or restores the
/// home indicator. The status bar is handled by Flutter's SystemChrome.
enum BetikReaderChrome {
  static func register(with messenger: FlutterBinaryMessenger) {
    let channel = FlutterMethodChannel(name: "betik/reader_chrome", binaryMessenger: messenger)
    channel.setMethodCallHandler { call, result in
      switch call.method {
      case "setHomeIndicatorHidden":
        guard let hidden = call.arguments as? Bool else {
          result(FlutterError(code: "bad-args", message: "Expected a Bool.", details: nil))
          return
        }
        DispatchQueue.main.async {
          BetikFlutterViewController.current?.homeIndicatorHidden = hidden
          result(nil)
        }
      default:
        result(FlutterMethodNotImplemented)
      }
    }
  }
}
