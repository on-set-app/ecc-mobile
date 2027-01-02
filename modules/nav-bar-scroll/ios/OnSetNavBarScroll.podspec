# Local Expo module (modules/nav-bar-scroll): tells UIKit which scroll view a
# tab root's navigation bar follows (the large title). No package.json, so the
# version lives here.
Pod::Spec.new do |s|
  s.name           = 'OnSetNavBarScroll'
  s.version        = '1.0.0'
  s.summary        = 'Names the scroll view a tab root navigation bar follows, for the large title.'
  s.description    = 'Registers the tab root list with UIViewController.setContentScrollView so the large title insets and collapses with it.'
  s.license        = { type: 'UNLICENSED' }
  s.author         = 'ON-SET'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }

  s.source_files = "**/*.{h,m,swift}"
end
