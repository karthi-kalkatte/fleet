import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DriversModule } from './drivers/drivers.module.js';
import { VehiclesModule } from './vehicles/vehicles.module.js';
import { TripsModule } from './trips/trips.module.js';
import { ExpensesModule } from './expenses/expenses.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { PayrollModule } from './payroll/payroll.module.js';
import { FuelModule } from './fuel/fuel.module.js';
import { AttendanceModule } from './attendance/attendance.module.js';
import { MaintenanceModule } from './maintenance/maintenance.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { SuppliersModule } from './suppliers/suppliers.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { BillingModule } from './billing/billing.module.js';
import { VehicleDocumentsModule } from './vehicle-documents/vehicle-documents.module.js';
import { LocationsModule } from './locations/locations.module.js';
import { UsersModule } from './users/users.module.js';
import { PartnerModule } from './partner/partner.module.js';
import { BidsModule } from './bids/bids.module.js';
import { MarketplaceModule } from './marketplace/marketplace.module.js';
import { SettingsModule } from './settings/settings.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),
    PrismaModule,
    AuthModule,
    DriversModule,
    VehiclesModule,
    TripsModule,
    ExpensesModule,
    ReportsModule,
    PayrollModule,
    FuelModule,
    AttendanceModule,
    MaintenanceModule,
    NotificationsModule,
    CustomersModule,
    SuppliersModule,
    BookingsModule,
    BillingModule,
    VehicleDocumentsModule,
    LocationsModule,
    UsersModule,
    PartnerModule,
    BidsModule,
    MarketplaceModule,
    SettingsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
