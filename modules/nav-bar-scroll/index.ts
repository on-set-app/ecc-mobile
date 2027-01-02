import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType, ReactNode } from 'react';
import type { ViewProps } from 'react-native';

// JS side of the local `OnSetNavBarScroll` module (iOS only; see
// ios/NavBarScrollModule.swift): a view that wraps a tab root's list and
// names its scroll view to the screen, so the large title follows it.
// Optional on purpose: Android, web and binaries built before this module
// get null and render the list as it is.

const NATIVE_MODULE_NAME = 'OnSetNavBarScroll';

export interface NavBarScrollViewProps extends ViewProps {
  children: ReactNode;
}

function loadView(): ComponentType<NavBarScrollViewProps> | null {
  if (requireOptionalNativeModule(NATIVE_MODULE_NAME) === null) return null;
  try {
    return requireNativeView<NavBarScrollViewProps>(NATIVE_MODULE_NAME);
  } catch {
    return null;
  }
}

/** The native view, or null where this binary does not ship it. */
export const NativeNavBarScrollView = loadView();
