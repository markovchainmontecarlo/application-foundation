import { Module } from '@nestjs/common';
import { ProductApiModule } from '@application-foundation/app-feature-api';
@Module({imports:[ProductApiModule]})
export class AppModule {}
