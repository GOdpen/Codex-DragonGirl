import CoreGraphics
import Foundation

// 只为一次性的 GitHub macOS 图形会话选择桌面。拒绝开发机、自托管机及显式静默运行。
let env = ProcessInfo.processInfo.environment
guard env["GITHUB_ACTIONS"] == "true", env["RUNNER_ENVIRONMENT"] == "github-hosted",
      env["DRAGONGIRL_TEST_DESKTOP"] == nil else {
    fatalError("此脚本只支持 GitHub 托管机")
}

// 1440 × 900 的管理窗口还要留出菜单栏、程序坞和移动空间。优先使用系统提供的 1080p 模式。
let display = CGMainDisplayID()
let modes = (CGDisplayCopyAllDisplayModes(display, nil) as? [CGDisplayMode]) ?? []
let candidates = modes.filter { $0.width >= 1600 && $0.height >= 1024 }
let preferred = candidates.min { a, b in
    abs(a.width - 1920) + abs(a.height - 1080) < abs(b.width - 1920) + abs(b.height - 1080)
}
print("运行器原始桌面", CGDisplayBounds(display), "可选分辨率", Set(modes.map { "\($0.width)x\($0.height)" }).sorted())
if let mode = preferred {
    // 选择仅在本登录会话生效的配置，进程结束后仍可供测试使用，不写入永久显示设置。
    var config: CGDisplayConfigRef?
    guard CGBeginDisplayConfiguration(&config) == .success, let config else { fatalError("无法配置托管桌面") }
    guard CGConfigureDisplayWithDisplayMode(config, display, mode, nil) == .success else {
        CGCancelDisplayConfiguration(config)
        fatalError("无法选择托管机显示模式")
    }
    guard CGCompleteDisplayConfiguration(config, .forSession) == .success else { fatalError("无法应用托管机显示模式") }
}
print("托管机验收桌面", CGDisplayBounds(display))
