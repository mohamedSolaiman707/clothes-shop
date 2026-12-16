import { S3Client } from "@aws-sdk/client-s3";

// Hardening phase: AWS credentials are SERVER-ONLY env vars
// (AWS_S3_*). They must never carry the NEXT_PUBLIC_ prefix — that
// prefix inlines values into the browser bundle. The old
// NEXT_PUBLIC_AWS_S3_* names are still read here as a server-side
// fallback so an existing deployment keeps working until its env is
// renamed; this module is only ever imported by server code (API
// routes / lib server helpers), so even the fallback values never
// reach the client. DEPRECATED: rename the env vars to AWS_S3_* and
// rotate the access key, since the old names may have exposed it.
function serverEnv(name: string): string | undefined {
  return process.env[name] ?? process.env[`NEXT_PUBLIC_${name}`];
}

export function awsS3BucketName(): string | undefined {
  return serverEnv("AWS_S3_BUCKET_NAME");
}

export const s3Client = new S3Client({
  region: serverEnv("AWS_S3_REGION"),
  credentials: {
    accessKeyId: serverEnv("AWS_S3_ACCESS_KEY_ID")!,
    secretAccessKey: serverEnv("AWS_S3_SECRET_ACCESS_KEY")!,
  },
});
