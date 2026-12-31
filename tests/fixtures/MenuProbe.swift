import CoreGraphics
import Foundation

// 只检查隔离测试进程的原生菜单或指定角色窗口矩形，不读取标题、截图或其他应用内容。
let owner = Int(CommandLine.arguments[1])!
let target = CommandLine.arguments.count > 2 ? Int(CommandLine.arguments[2])! : nil
let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
let matches = windows.compactMap { info -> [String: Any]? in
    guard (info[kCGWindowOwnerPID as String] as? Int) == owner,
          (info[kCGWindowAlpha as String] as? Double ?? 1) > 0.01,
          let bounds = info[kCGWindowBounds as String] as? NSDictionary,
          let rect = CGRect(dictionaryRepresentation: bounds), rect.width >= 80, rect.height >= 60 else { return nil }
    // 角色和弹出菜单分开采样，普通窗口不得作为菜单展开的证据。
    if let target {
        guard (info[kCGWindowNumber as String] as? Int) == target else { return nil }
    } else {
        guard (info[kCGWindowLayer as String] as? Int ?? 0) >= CGWindowLevelForKey(.popUpMenuWindow) else { return nil }
    }
    return ["id": info[kCGWindowNumber as String] ?? 0, "x": rect.minX, "y": rect.minY, "width": rect.width, "height": rect.height,
            "alpha": info[kCGWindowAlpha as String] ?? 1]
}
let data = try! JSONSerialization.data(withJSONObject: matches)
FileHandle.standardOutput.write(data)
