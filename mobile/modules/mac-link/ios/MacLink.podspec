Pod::Spec.new do |s|
  s.name           = 'MacLink'
  s.version        = '0.1.0'
  s.summary        = 'Waits for the paired Mac to connect'
  s.author         = 'yashdev9274'
  s.homepage       = 'https://github.com/yashdev9274/phonedock'
  s.license        = { :type => 'MIT with Commons Clause', :file => '../../../../LICENSE' }
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/yashdev9274/phonedock.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '*.swift'
  s.frameworks = 'Network', 'CryptoKit'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
