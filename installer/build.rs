use std::{env, fs, path::PathBuf, process::Command};

fn main() {
    assert_eq!(
        env::var("TARGET").unwrap(),
        "x86_64-pc-windows-msvc",
        "Use the MSVC toolchain for the static WebView2 loader"
    );
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let path = PathBuf::from("../target/setup/Webify.ico")
        .canonicalize()
        .expect("Run installer/build.ps1");
    let version = fs::read_to_string("../Cargo.toml")
        .unwrap()
        .lines()
        .find_map(|s| {
            s.strip_prefix("version = \"")?
                .strip_suffix('"')
                .map(str::to_owned)
        })
        .unwrap();
    let release = PathBuf::from(format!("../target/setup/Webify-{version}"));
    let bytes: u64 = [
        "Webify.exe",
        "WebView2Loader.dll",
        "xray.exe",
        "Three-LICENSE.txt",
        "Xray-LICENSE.txt",
        "README.md",
    ]
    .iter()
    .map(|name| fs::metadata(release.join(name)).unwrap().len())
    .sum();
    println!(
        "cargo:rustc-env=WEBIFY_SIZE={}",
        bytes.div_ceil(1024 * 1024)
    );
    let number = version.replace('.', ",");
    let icon = path
        .to_string_lossy()
        .trim_start_matches(r"\\?\")
        .replace('\\', "/");
    let resource = format!(
        r#"
1 ICON "{icon}"
1 VERSIONINFO
FILEVERSION {number},0
PRODUCTVERSION {number},0
FILETYPE 1
BEGIN
 BLOCK "StringFileInfo"
 BEGIN
  BLOCK "040904B0"
  BEGIN
   VALUE "CompanyName", "SanLARAN"
   VALUE "FileDescription", "Webify Setup"
   VALUE "FileVersion", "{version}.0"
   VALUE "ProductName", "Webify"
   VALUE "ProductVersion", "{version}"
   VALUE "OriginalFilename", "Webify-Setup.exe"
  END
 END
 BLOCK "VarFileInfo"
 BEGIN
  VALUE "Translation", 0x409, 1200
 END
END
"#
    );
    let source = out.join("installer.rc");
    let res = out.join("installer.res");
    fs::write(&source, resource).unwrap();
    let rc = env::var_os("WEBIFY_RC").unwrap_or_else(|| "rc.exe".into());
    assert!(
        Command::new(rc)
            .args(["/nologo", "/c65001", "/fo"])
            .arg(&res)
            .arg(source)
            .status()
            .unwrap()
            .success()
    );
    println!("cargo:rustc-link-arg={}", res.display());
    println!("cargo:rustc-link-arg=/MANIFEST:EMBED");
    println!("cargo:rustc-link-arg=/MANIFESTUAC:level='asInvoker' uiAccess='false'");
    println!("cargo:rustc-env=WEBIFY_VERSION={version}");
    for file in ["../Cargo.toml", "../target/setup/Webify.ico", "build.rs"] {
        println!("cargo:rerun-if-changed={file}");
    }
}
