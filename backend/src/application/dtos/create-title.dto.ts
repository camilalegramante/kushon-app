import {
  ArrayUnique,
  IsString,
  IsOptional,
  IsArray,
  IsNotEmpty,
  ValidateNested,
  IsInt,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateVolumeDto {
  @IsInt({
    message: 'O número de cada volume deve ser um inteiro maior que zero',
  })
  @Min(1, {
    message: 'O número de cada volume deve ser um inteiro maior que zero',
  })
  number: number;

  @IsOptional()
  @IsString({ message: 'O título de cada volume deve ser um texto' })
  title?: string;

  @IsOptional()
  @IsString({ message: 'O endereço da capa deve ser um texto' })
  coverImage?: string;
}

export class CreateTitleDto {
  @IsString({ message: 'Informe o nome do título' })
  @IsNotEmpty({ message: 'Informe o nome do título' })
  name: string;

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

  @IsString({ message: 'Informe a editora' })
  publisherId: string;

  @ArrayUnique((volume?: CreateVolumeDto) => volume?.number, {
    message: 'Há volumes com o mesmo número',
  })
  @ValidateNested({ each: true, message: 'A lista de volumes é inválida' })
  @Type(() => CreateVolumeDto)
  // Last, because decorators are checked from the bottom up and only the first error is shown.
  @IsArray({ message: 'A lista de volumes é inválida' })
  volumes: CreateVolumeDto[];
}
