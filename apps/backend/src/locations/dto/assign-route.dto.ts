import { IsUUID } from 'class-validator';

export class AssignRouteDto {
  @IsUUID()
  bookingId!: string;
}
