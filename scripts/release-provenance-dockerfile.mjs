export const PREMIUM_DOCKERFILE_PATH = "background-service/Dockerfile";

export function injectReleaseProvenanceDockerfile(dockerfile) {
  const copyLine = "COPY background-service ./background-service";
  const occurrences = dockerfile.split(copyLine).length - 1;
  if (occurrences !== 1) {
    throw new Error("Premium Dockerfile must contain exactly one background-service copy step.");
  }
  return dockerfile.replace(
    copyLine,
    `${copyLine}\nCOPY release-provenance.json /app/release-provenance.json`,
  );
}
