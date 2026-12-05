import { IsOptional, IsUUID } from 'class-validator';

export class PartnerListQueryDto {
  @IsOptional()
  @IsUUID()
  locationId?: string;
}
