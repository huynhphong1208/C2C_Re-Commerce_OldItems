import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

// BR-01: >= 8 ký tự, ít nhất 1 chữ hoa, 1 chữ số, 1 ký tự đặc biệt
const STRONG_PASSWORD_REGEX =
  /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,100}$/;
const STRONG_PASSWORD_MESSAGE =
  'Mật khẩu tối thiểu 8 ký tự, gồm ít nhất 1 chữ hoa, 1 chữ số và 1 ký tự đặc biệt';

export class RegisterDto {
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email: string;

  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  password: string;

  @IsString()
  @MinLength(2, { message: 'Họ tên tối thiểu 2 ký tự' })
  @MaxLength(100, { message: 'Họ tên tối đa 100 ký tự' })
  fullName: string;

  @IsString()
  @Matches(/^[a-zA-Z0-9_.-]{3,30}$/, {
    message: 'Tên người dùng 3–30 ký tự, chỉ gồm chữ, số, dấu chấm, gạch dưới/ngang',
  })
  username: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  referralCode?: string;
}

export class LoginDto {
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email: string;

  @IsString()
  @MinLength(1, { message: 'Vui lòng nhập mật khẩu' })
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(1, { message: 'Vui lòng nhập mật khẩu hiện tại' })
  currentPassword: string;

  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  newPassword: string;
}

export class SendOtpDto {
  @IsString()
  @Matches(/^(0|\+84)[35789]\d{8}$/, {
    message: 'Số điện thoại Việt Nam không hợp lệ',
  })
  phone: string;
}

export class VerifyOtpDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Mã OTP gồm đúng 6 chữ số' })
  code: string;
}

