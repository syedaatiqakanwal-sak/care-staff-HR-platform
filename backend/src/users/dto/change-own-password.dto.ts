import { IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';

export class ChangeOwnPasswordDto {
    @IsString()
    @IsNotEmpty()
    currentPassword: string;

    @IsNotEmpty()
    @MinLength(8, { message: 'Password must be at least 8 characters' })
    @Matches(/((?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_]))/, {
        message: 'Password must contain uppercase, lowercase, number and special character',
    })
    newPassword: string;
}
