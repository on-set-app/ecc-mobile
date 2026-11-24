# Local Expo module (modules/place-search): MKLocalSearch for the location
# picker's search bar. No package.json, so the version lives here.
Pod::Spec.new do |s|
  s.name           = 'PlaceSearch'
  s.version        = '1.0.0'
  s.summary        = 'Apple Maps place search (MKLocalSearch) for ON-SET'
  s.description    = 'Searches places with MKLocalSearch, biased to a map region, for the ON-SET location picker.'
  s.license        = { type: 'UNLICENSED' }
  s.author         = 'ON-SET'
  s.homepage       = 'https://on-set.app'
  s.platforms      = {
    :ios => '16.4'
  }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MapKit'

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
