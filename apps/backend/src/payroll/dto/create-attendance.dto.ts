import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { AttendanceStatus } from '../../generated/prisma/client.js';

export class CreateAttendanceDto {
  @IsUUID()
  driverId: string;

  @IsDateString()
  attendanceDate: string;

  @IsIn([
    AttendanceStatus.FULL_DAY,
    AttendanceStatus.HALF_DAY,
    AttendanceStatus.ABSENT,
  ])
  status: AttendanceStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsDateString()
  checkInAt?: string;

  @IsOptional()
  @IsDateString()
  checkOutAt?: string;
}
