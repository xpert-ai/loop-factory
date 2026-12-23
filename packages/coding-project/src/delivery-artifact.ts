import { createHash } from 'node:crypto'
import type { ArtifactsApi, ProjectPipelineContext } from '@xpert-ai/plugin-sdk'
import { artifactRefSchema, developmentManifestSchema } from './schemas'
import { conflict } from './errors'

type FileRef = { artifactId: string; versionId: string }

export async function readDeliveryArtifact(api: ArtifactsApi, c: ProjectPipelineContext, ref: FileRef) {
  const { artifact, version, buffer, fileName } = await api.readArtifactVersion({
    artifactId: ref.artifactId,
    artifactVersionId: ref.versionId,
    purpose: 'copy'
  })
  if (
    artifact.id !== ref.artifactId ||
    version.artifactId !== ref.artifactId ||
    version.id !== ref.versionId ||
    artifact.projectId !== c.projectId ||
    artifact.tenantId !== c.actor.tenantId ||
    (artifact.organizationId ?? null) !== (c.actor.organizationId ?? null)
  )
    throw conflict('CODING_ARTIFACT_SCOPE_MISMATCH')
  const reference = artifactRefSchema.parse({
    artifactId: artifact.id,
    versionId: version.id,
    fileName,
    size: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex')
  })
  return { buffer, fileName, reference, artifact, version }
}

type Development = ReturnType<typeof developmentManifestSchema.parse>

// The source task may predate the delivery workflow. In that case its accepted
// package is still authoritative even though release metadata must be supplied.
export async function verifyOriginalPackage(
  api: ArtifactsApi,
  c: ProjectPipelineContext,
  files: FileRef[],
  candidate: Development
) {
  let original: Development | undefined
  const matches = new Set<string>()
  for (const ref of files) {
    const { fileName, buffer, reference } = await readDeliveryArtifact(api, c, ref)
    if (reference.sha256 === candidate.package.sha256) matches.add(fileName)
    if (fileName !== 'delivery-manifest.json') continue
    if (original || buffer.length > 64 * 1024) throw conflict('CODING_ACCEPTED_PACKAGE_CHANGED')
    try {
      original = developmentManifestSchema.parse(JSON.parse(buffer.toString('utf8')))
    } catch {
      throw conflict('CODING_ACCEPTED_PACKAGE_CHANGED')
    }
  }
  if (
    !matches.has(original?.package.fileName ?? candidate.package.fileName) ||
    (original &&
      (original.package.sha256 !== candidate.package.sha256 ||
        original.packageName !== candidate.packageName ||
        original.packageVersion !== candidate.packageVersion))
  )
    throw conflict('CODING_ACCEPTED_PACKAGE_CHANGED')
}
