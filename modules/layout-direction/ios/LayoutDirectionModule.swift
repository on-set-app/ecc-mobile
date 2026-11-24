import ExpoModulesCore
import UIKit

// Keeps UIKit's layout-direction trait in step with the in-app language.
//
// React Native lays the app out right-to-left from a JS `direction` style, and
// react-native-screens mirrors each navigation bar with
// semanticContentAttribute. UIKit still resolves directional symbols (the back
// chevron) and natural alignment from the trait collection, which follows the
// device language. With the app in English on an Arabic phone that drew a ">"
// back chevron on the left. Overriding the window scene's trait makes every
// window, view controller and system control under it agree with the app.
public class LayoutDirectionModule: Module {
  private static let rightToLeft = "rtl"

  public func definition() -> ModuleDefinition {
    Name("OnSetLayoutDirection")

    AsyncFunction("setLayoutDirection") { (direction: String) in
      LayoutDirectionModule.apply(
        direction == LayoutDirectionModule.rightToLeft ? .rightToLeft : .leftToRight
      )
    }.runOnQueue(.main)
  }

  private static func apply(_ layoutDirection: UITraitEnvironmentLayoutDirection) {
    // Trait overrides exist from iOS 17. Older systems keep the device
    // direction for UIKit chrome; the React Native layout is unaffected.
    guard #available(iOS 17.0, *) else {
      return
    }
    for case let windowScene as UIWindowScene in UIApplication.shared.connectedScenes {
      windowScene.traitOverrides.layoutDirection = layoutDirection
    }
  }
}
