import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreatePublisherDto {
  @IsString({ message: 'Informe o nome da editora' })
  @IsNotEmpty({ message: 'Informe o nome da editora' })
  name: string;

  @IsOptional()
  @IsString({ message: 'O país deve ser um texto' })
  country?: string;
}
