Pod::Spec.new do |s|
  s.name           = 'OnSetLayoutDirection'
  s.version        = '1.0.0'
  s.summary        = 'Keeps the UIKit layout-direction trait in step with the in-app language.'
  s.description    = 'Overrides the window scene layout-direction trait so native chrome follows the ON-SET language.'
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
