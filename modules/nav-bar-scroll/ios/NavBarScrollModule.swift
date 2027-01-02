import ExpoModulesCore
import UIKit

// The scroll view a tab root's navigation bar follows (DESIGN.md, Navigation
// rules; src/design/components/TabRootScroll.tsx).
//
// The large title insets the page for its full height at rest and collapses
// into the bar as the page scrolls only while the bar follows the page's
// scroll view. UIKit picks that scroll view itself by a private search of the
// screen's first subviews, when the screen appears. A tab root's list is
// several React views below the screen and often mounts after it appears
// (the loaded list after a spinner, another segment's list): on iOS 26 the
// bar then followed nothing, so the large title stayed expanded over a page
// inset only for the compact bar. This view wraps the list and names its
// scroll view to the screen's view controller with
// `setContentScrollView(_:for: .top)` (iOS 15+), every time it is mounted,
// and takes it back when it is removed.
public class NavBarScrollModule: Module {
  public func definition() -> ModuleDefinition {
    Name("OnSetNavBarScroll")

    View(NavBarScrollView.self) {}
  }
}

final class NavBarScrollView: ExpoView {
  private weak var registeredController: UIViewController?
  private weak var registeredScrollView: UIScrollView?

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil {
      register()
    }
  }

  override func didMoveToSuperview() {
    super.didMoveToSuperview()
    // Unmounted (React Native keeps the views for reuse, so the controller's
    // weak reference would otherwise keep pointing at a detached list).
    if superview == nil {
      unregister()
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    register()
  }

  override func mountChildComponentView(_ childComponentView: UIView, index: Int) {
    super.mountChildComponentView(childComponentView, index: index)
    register()
  }

  override func unmountChildComponentView(_ childComponentView: UIView, index: Int) {
    if let scrollView = registeredScrollView, scrollView.isDescendant(of: childComponentView) {
      unregister()
    }
    super.unmountChildComponentView(childComponentView, index: index)
  }

  private func register() {
    guard window != nil, let scrollView = firstScrollView(), let controller = owningController() else {
      return
    }
    if registeredController !== controller {
      unregister()
    }
    registeredController = controller
    registeredScrollView = scrollView
    if controller.contentScrollView(for: .top) !== scrollView {
      controller.setContentScrollView(scrollView, for: .top)
    }
  }

  private func unregister() {
    if let controller = registeredController, let scrollView = registeredScrollView,
      controller.contentScrollView(for: .top) === scrollView {
      controller.setContentScrollView(nil, for: .top)
    }
    registeredController = nil
    registeredScrollView = nil
  }

  /// The wrapped list's UIScrollView: the first subview of each view down
  /// (React Native's ScrollView is a view holding its UIScrollView).
  private func firstScrollView() -> UIScrollView? {
    var view = subviews.first
    while let current = view {
      if let scrollView = current as? UIScrollView {
        return scrollView
      }
      view = current.subviews.first
    }
    return nil
  }

  /// The nearest view controller above: the tab root's screen, whose
  /// navigation item carries the large title.
  private func owningController() -> UIViewController? {
    var responder: UIResponder? = next
    while let current = responder {
      if let controller = current as? UIViewController {
        return controller
      }
      responder = current.next
    }
    return nil
  }
}
