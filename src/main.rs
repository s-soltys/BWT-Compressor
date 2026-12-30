use std::process::ExitCode;

fn usage() {
    eprintln!("BWT-Compressor (Rust)\n");
    eprintln!("Usage:");
    eprintln!("  bwt compress   <input> <output>");
    eprintln!("  bwt decompress <input> <output>");
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().collect();
    if args.len() != 4 {
        usage();
        return ExitCode::from(2);
    }
    let (mode, input_path, output_path) = (&args[1][..], &args[2], &args[3]);

    let data = match std::fs::read(input_path) {
        Ok(d) => d,
        Err(e) => {
            eprintln!("error reading {input_path}: {e}");
            return ExitCode::FAILURE;
        }
    };

    match mode {
        "compress" => {
            let out = bwt_compressor::compress(&data);
            if let Err(e) = std::fs::write(output_path, &out) {
                eprintln!("error writing {output_path}: {e}");
                return ExitCode::FAILURE;
            }
            let ratio = if data.is_empty() {
                0.0
            } else {
                100.0 * out.len() as f64 / data.len() as f64
            };
            println!(
                "compressed {} -> {} bytes ({:.1}% of original)",
                data.len(),
                out.len(),
                ratio
            );
        }
        "decompress" => match bwt_compressor::decompress(&data) {
            Ok(out) => {
                if let Err(e) = std::fs::write(output_path, &out) {
                    eprintln!("error writing {output_path}: {e}");
                    return ExitCode::FAILURE;
                }
                println!("decompressed {} -> {} bytes", data.len(), out.len());
            }
            Err(e) => {
                eprintln!("decompression failed: {e}");
                return ExitCode::FAILURE;
            }
        },
        _ => {
            usage();
            return ExitCode::from(2);
        }
    }
    ExitCode::SUCCESS
}
