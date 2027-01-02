# Local Expo module (modules/scroll-edge): the page's bottom scroll edge effect
# behind the floating dock (iOS 26+). No package.json, so the version lives here.
Pod::Spec.new do |s|
  s.name           = 'OnSetScrollEdge'
  s.version        = '1.0.0'
  s.summary        = 'Puts a page scroll view bottom edge effect behind controls floating over it.'
  s.description    = 'Adds UIScrollEdgeElementContainerInteraction (iOS 26+) to the view holding the floating dock, pointed at the page scroll view behind it.'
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
