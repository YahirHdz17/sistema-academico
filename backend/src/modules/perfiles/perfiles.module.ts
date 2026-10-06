import { Global, Module } from '@nestjs/common';
import { PerfilesService } from './perfiles.service';

@Global()
@Module({ providers: [PerfilesService], exports: [PerfilesService] })
export class PerfilesModule {}