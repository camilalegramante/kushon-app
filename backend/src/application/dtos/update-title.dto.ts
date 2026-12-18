import {
  ArrayUnique,
  IsString,
  IsOptional,
  IsArray,
  IsInt,
  IsNotEmpty,
  Min,
  ValidateNested,
  IsEnum,
} from 'class-validator';
import { Type } from 'class-transformer';
import { TitleStatus } from '../../domain/value-objects/enums';

class UpdateVolumeDto {
  @IsOptional()
  @IsString({ message: 'O título de cada volume deve ser um texto' })
  title?: string;

  @IsInt({
    message: 'O número de cada volume deve ser um inteiro maior que zero',
  })
  @Min(1, {
    message: 'O número de cada volume deve ser um inteiro maior que zero',
  })
  number: number;
}

export class UpdateTitleDto {
  @IsOptional()
  @IsString({ message: 'Informe o nome do título' })
  @IsNotEmpty({ message: 'Informe o nome do título' })
  name?: string;

  @IsOptional()
  @IsString({ message: 'A sinopse deve ser um texto' })
  synopsis?: string;

  @IsOptional()
  @IsString({ message: 'O autor deve ser um texto' })
  author?: string;

  @IsOptional()
  @IsString({ message: 'O gênero deve ser um texto' })
  genre?: string;

  @IsOptional()
  @IsString({ message: 'O endereço da capa deve ser um texto' })
  coverImage?: string;

  @IsOptional()
  @IsEnum(TitleStatus, { message: 'Status inválido' })
  status?: TitleStatus;

  @IsOptional()
  @IsString({ message: 'Informe a editora' })
  publisherId?: string;

  @IsOptional()
  @ArrayUnique((volume?: UpdateVolumeDto) => volume?.number, {
    message: 'Há volumes com o mesmo número',
  })
  @ValidateNested({ each: true, message: 'A lista de volumes é inválida' })
  @Type(() => UpdateVolumeDto)
  // Last, because decorators are checked from the bottom up and only the first error is shown.
  @IsArray({ message: 'A lista de volumes é inválida' })
  volumes?: UpdateVolumeDto[];
}
