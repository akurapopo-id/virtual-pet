// swift-tools-version:6.0
import PackageDescription

let package = Package(
    name: "VirtualPet",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(
            name: "VirtualPet",
            path: "Sources/VirtualPet",
            swiftSettings: [.swiftLanguageMode(.v5)]
        )
    ]
)
