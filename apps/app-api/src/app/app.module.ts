import { Module } from '@nestjs/common';
import { ProductApiModule } from '@application-foundation/feature-api/app';
@Module({imports:[ProductApiModule]})
export class AppModule {}
