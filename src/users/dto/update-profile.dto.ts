import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Sardor' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Alimov' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  lastName?: string;

  @ApiPropertyOptional({
    enum: ['classic', 'hero'],
    example: 'classic',
    description: 'Admin panel UI mode',
  })
  @IsOptional()
  @IsIn(['classic', 'hero'])
  uiMode?: 'classic' | 'hero';
}
