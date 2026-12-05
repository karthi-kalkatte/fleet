import { IsIn } from 'class-validator';

export class ConfirmTripDocumentDto {
  @IsIn(['LR', 'POD']) target: 'LR' | 'POD';
}
