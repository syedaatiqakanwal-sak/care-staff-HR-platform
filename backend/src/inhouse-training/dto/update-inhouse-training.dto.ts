import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsOptional, IsString, IsUUID, ValidateIf } from 'class-validator';

export class UpdateInHouseTrainingDto {
    @IsOptional()
    @ValidateIf((_, value) => value !== null)
    @IsString()
    enrollmentDate?: string | null;

    @IsOptional()
    @ValidateIf((_, value) => value !== null)
    @IsString()
    completionDate?: string | null;

    @IsOptional()
    @ValidateIf((_, value) => value !== null)
    @IsIn(['enrolled', 'progressing', 'completed'])
    status?: string | null;
}

export class UpdateInHouseCertificateGroupDto extends UpdateInHouseTrainingDto {
    @IsArray()
    @ArrayMinSize(8)
    @ArrayMaxSize(8)
    @IsUUID('4', { each: true })
    recordIds: string[];
}
