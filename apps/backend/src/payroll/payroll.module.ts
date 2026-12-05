import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PayrollController } from './payroll.controller.js';
import { PayrollService } from './payroll.service.js';

@Module({
  imports: [AuthModule],
  controllers: [PayrollController],
  providers: [PayrollService],
})
export class PayrollModule {}
