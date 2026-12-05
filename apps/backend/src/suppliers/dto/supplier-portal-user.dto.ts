import { IsString, Matches, MaxLength } from 'class-validator';

export class CreateSupplierPortalUserDto {
  @IsString() @MaxLength(120) name: string;

  @Matches(/^[6-9]\d{9}$/, { message: 'Enter a valid 10-digit mobile number' })
  phone: string;
}
