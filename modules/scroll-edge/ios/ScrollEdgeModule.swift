import ExpoModulesCore
import UIKit

// The page's bottom scroll edge effect behind the floating dock (DESIGN.md,
// Materials; src/design/components/FloatingActionBar.tsx).
//
// Apple's rule for controls that float over content: no solid or
// semi-opaque fill beneath them, but the scroll view's edge effect, which
// softens the content under the controls so they read above it. On iOS 26
// a scroll view draws that effect under the system's bars by itself; for
// our own floating controls it has to be told where they are, with
// `UIScrollEdgeElementContainerInteraction` on the view that holds them:
// its `scrollView` is the page behind, its `edge` the bottom.
//
// This view is that holder. It finds the page's scroll view itself: the
// dock is drawn after the page, as the last child of the screen's root
// view, so the page's scroll view is in a view drawn before it (at the same
// level or one further up), outermost (the photo pager and segment rows
// inside it are not it), and lies behind the dock. It looks again each
// time it is put on screen, laid out or given other buttons, and keeps the
// one it found while that one is still on screen.
//
// The effect's style is the scroll view's own (`bottomEdgeEffect`, left at
// the screen's `automatic`, react-native-screens); this view only tells it
// where the controls are. Before iOS 26 (or built with an older SDK) it is
// a plain view: the JS side draws its soft fade there instead and never
// mounts this view.
public class ScrollEdgeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("OnSetScrollEdge")

    View(ScrollEdgeElementsView.self) {}
  }
}

final class ScrollEdgeElementsView: ExpoView {
  /// The `UIScrollEdgeElementContainerInteraction` (iOS 26+), untyped so the
  /// view itself still builds for older systems.
  private var interaction: UIInteraction?

  override func didMoveToWindow() {
    super.didMoveToWindow()
    guard window != nil else { return }
    attach()
    // The page may be committed in the same transaction and laid out just
    // after this view: look once more on the next turn.
    DispatchQueue.main.async { [weak self] in
      self?.attach()
    }
  }

  override func didMoveToSuperview() {
    super.didMoveToSuperview()
    // Unmounted (React Native keeps views for reuse): let the page go.
    if superview == nil {
      detach()
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    attach()
  }

  override func mountChildComponentView(_ childComponentView: UIView, index: Int) {
    super.mountChildComponentView(childComponentView, index: index)
    attach()
  }

  private func attach() {
    guard window != nil else { return }
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
      let current = interaction as? UIScrollEdgeElementContainerInteraction
      if let page = current?.scrollView, page.window === window {
        return
      }
      guard let page = pageScrollView() else { return }
      let container: UIScrollEdgeElementContainerInteraction
      if let current {
        container = current
      } else {
        container = UIScrollEdgeElementContainerInteraction()
        container.edge = .bottom
        addInteraction(container)
        interaction = container
      }
      container.scrollView = page
    }
    #endif
  }

  private func detach() {
    if let interaction {
      removeInteraction(interaction)
    }
    interaction = nil
  }

  /// The page's scroll view behind this view: in the views drawn before it,
  /// at its own level and then each level up to the screen's root view, the
  /// outermost scroll view that lies behind it (the largest, if several do).
  private func pageScrollView() -> UIScrollView? {
    let frame = convert(bounds, to: nil)
    var child: UIView = self
    var level = superview
    while let container = level, !(container is UIScrollView) {
      var best: UIScrollView?
      var bestArea: CGFloat = 0
      for sibling in container.subviews {
        if sibling === child { break }
        for candidate in outermostScrollViews(in: sibling) {
          let candidateFrame = candidate.convert(candidate.bounds, to: nil)
          let area = candidateFrame.width * candidateFrame.height
          if candidateFrame.intersects(frame), area > bestArea {
            best = candidate
            bestArea = area
          }
        }
      }
      if let best {
        return best
      }
      // The screen's root view: the page is not above it.
      if container.next is UIViewController {
        return nil
      }
      child = container
      level = container.superview
    }
    return nil
  }

  /// Scroll views in `view`, not descending into one (a nested pager or row
  /// is never the page); text views and hidden views are skipped.
  private func outermostScrollViews(in view: UIView) -> [UIScrollView] {
    if view.isHidden || view is UITextView {
      return []
    }
    if let scrollView = view as? UIScrollView {
      return [scrollView]
    }
    return view.subviews.flatMap { outermostScrollViews(in: $0) }
  }
}
