<?php

namespace App\Support;

use RuntimeException;

class Totp
{
    public const DEFAULT_DIGITS = 6;
    public const PERIOD = 30;
    public const WINDOW = 1;

    public static function generateSecret(int $bytes = 20): string
    {
        if ($bytes < 10) {
            throw new RuntimeException('Secret size must be at least 10 bytes.');
        }

        return self::base32Encode(random_bytes($bytes));
    }

    public static function provisioningUri(string $email, string $issuer, string $secret): string
    {
        $label = rawurlencode(sprintf('%s:%s', $issuer, $email));
        $encodedIssuer = rawurlencode($issuer);

        return sprintf('otpauth://totp/%s?secret=%s&issuer=%s&period=%d', $label, $secret, $encodedIssuer, self::PERIOD);
    }

    public static function generateCode(string $secret, ?int $timestamp = null, int $digits = self::DEFAULT_DIGITS): string
    {
        $timestamp ??= time();
        $counter = intdiv($timestamp, self::PERIOD);

        return self::hotp(self::base32Decode($secret), $counter, $digits);
    }

    public static function verify(string $secret, ?string $code, int $window = self::WINDOW, int $digits = self::DEFAULT_DIGITS): bool
    {
        if ($code === null || !preg_match('/^\d{' . $digits . '}$/', $code)) {
            return false;
        }

        $key = self::base32Decode($secret);
        $timestamp = intdiv(time(), self::PERIOD);

        for ($i = -$window; $i <= $window; $i++) {
            $expected = self::hotp($key, $timestamp + $i, $digits);
            if (hash_equals($expected, $code)) {
                return true;
            }
        }

        return false;
    }

    protected static function hotp(string $key, int $counter, int $digits): string
    {
        $high = intdiv($counter, 0x100000000);
        $low = $counter % 0x100000000;
        $binaryCounter = pack('NN', $high, $low);

        $hash = hash_hmac('sha1', $binaryCounter, $key, true);
        $offset = ord(substr($hash, -1)) & 0x0F;
        $slice = substr($hash, $offset, 4);
        $value = unpack('N', $slice)[1] & 0x7FFFFFFF;
        $code = $value % (10 ** $digits);

        return str_pad((string) $code, $digits, '0', STR_PAD_LEFT);
    }

    protected static function base32Encode(string $data): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $binary = '';

        foreach (str_split($data) as $char) {
            $binary .= str_pad(decbin(ord($char)), 8, '0', STR_PAD_LEFT);
        }

        $chunks = str_split($binary, 5);
        $encoded = '';

        foreach ($chunks as $chunk) {
            if (strlen($chunk) < 5) {
                $chunk = str_pad($chunk, 5, '0', STR_PAD_RIGHT);
            }

            $encoded .= $alphabet[bindec($chunk)];
        }

        return $encoded;
    }

    protected static function base32Decode(string $secret): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $normalized = strtoupper($secret);
    $normalized = str_replace('=', '', $normalized);
        $binary = '';

        foreach (str_split($normalized) as $char) {
            $position = strpos($alphabet, $char);
            if ($position === false) {
                throw new RuntimeException('Invalid Base32 character encountered.');
            }

            $binary .= str_pad(decbin($position), 5, '0', STR_PAD_LEFT);
        }

        $bytes = str_split($binary, 8);
        $decoded = '';

        foreach ($bytes as $byte) {
            if (strlen($byte) < 8) {
                continue;
            }

            $decoded .= chr(bindec($byte));
        }

        return $decoded;
    }
}
