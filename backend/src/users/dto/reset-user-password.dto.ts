import {
    IsBoolean,
    IsNotEmpty,
    Matches,
    MinLength,
    ValidateIf,
} from 'class-validator';

export class ResetUserPasswordDto {
    @IsBoolean()
    autoGenerate: boolean;

    @ValidateIf((dto: ResetUserPasswordDto) => dto.autoGenerate === false)
    @IsNotEmpty()
    @MinLength(8, { message: 'Password must be at least 8 characters' })
    @Matches(/((?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_]))/, {
        message: 'Password must contain uppercase, lowercase, number and special character',
    })
    password?: string;

    @IsBoolean()
    sendEmail: boolean;
}
