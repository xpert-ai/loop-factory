import { pluginAdapters } from './plugin-development/adapters'
import { LocalPackageReport } from './file-delivery/dashboard'
import { TypeOrmModule } from '@nestjs/typeorm'
import { XpertServerPlugin } from '@xpert-ai/plugin-sdk'
import { CodingDelivery, CodingDeliveryWork } from './entities'
import { CodingDeliveryStore } from './store'
import { CodingEvidenceService } from './evidence'
import { CodingDeliveryService } from './delivery.service'
import { CodingDeliveryMiddleware } from './middleware'
import { CodingPipelineContribution } from './pipeline'
import { adapters } from './adapters'
import { CodingDeploymentService } from './deployment'
import { CodingDeploymentRequestResolver } from './deployment-request'
import { CodingGitService } from './git'
import { FileDeliveryCase, FileDeliveryOperation } from './file-delivery/entities'
import { FileDeliveryFiles } from './file-delivery/files'
import { FileDeliveryStore } from './file-delivery/store'
import { FileDeliveryStages } from './file-delivery/stages'
import { FileImplementation } from './file-delivery/implementation'
import { FileDeliveryMiddleware, PackageFileMiddleware } from './file-delivery/middleware'
import { FileDeliveryContribution } from './file-delivery/pipeline'
import { FileDeliveryView } from './file-delivery/delivery-view'
import { fileAdapters } from './file-delivery/adapters'

export const entities = [CodingDelivery, CodingDeliveryWork, FileDeliveryCase, FileDeliveryOperation]
@XpertServerPlugin({
  imports: [TypeOrmModule.forFeature(entities)], entities,
  providers: [CodingDeliveryStore, CodingEvidenceService, CodingDeliveryService,
    CodingDeliveryMiddleware, CodingPipelineContribution, CodingDeploymentRequestResolver, CodingDeploymentService, CodingGitService, ...adapters,
    LocalPackageReport, FileDeliveryView, FileDeliveryFiles, FileDeliveryStore, FileDeliveryStages, FileImplementation, FileDeliveryMiddleware, PackageFileMiddleware, FileDeliveryContribution, ...fileAdapters, ...pluginAdapters]
})
export class CodingProjectModule {}
