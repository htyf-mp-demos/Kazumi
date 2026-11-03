// Copyright 2014 The Flutter Authors. BSD-3-Clause; see docs/licenses/flutter.txt.
// Source compiled ink_sparkle.frag math is unchanged. Only Metal stage/buffer
// declarations, mod template specialization, entrypoint/return, fast namespace and coordinate names become
// SkSL syntax. Regenerate with .htyf/make-ink-sparkle140-shader.py.
/** Android Source ink shader; 28 uniforms in original setFloat order. Native
 * backend/precision/raster acceptance remains separate from shader compilation. */
export const SOURCE_INK_SPARKLE_SKSL = `float2 sourceMod(float2 x, float2 y) { return x - y * floor(x / y); }
uniform float4 u_color;
uniform float4 u_composite_1;
uniform float2 u_center;
uniform float u_max_radius;
uniform float2 u_resolution_scale;
uniform float2 u_noise_scale;
uniform float u_noise_phase;
uniform float2 u_circle1;
uniform float2 u_circle2;
uniform float2 u_circle3;
uniform float2 u_rotation1;
uniform float2 u_rotation2;
uniform float2 u_rotation3;
float4 main(float2 coord) {
    float2 _366 = coord * u_resolution_scale;
    float _378 = u_max_radius * u_composite_1.w;
    float2 _474 = _366 * float2(0.800000011920928955078125);
    float _568 = 1.0 - smoothstep(-0.7265625, 2.7265625, distance(sourceMod((float2x2(float2(u_rotation1.x, -u_rotation1.y), float2(u_rotation1.yx)) * (u_circle1 - _474)) + u_circle1, float2(0.17000000178813934326171875)) * float2(1.25), float2(0.10625000298023223876953125)) * 14.47963809967041015625);
    float _386 = 0.0500000007450580596923828125 * u_max_radius;
    float _743 = u_composite_1.z * 0.5;
    float _746 = distance(coord, u_center);
    float _748 = 1.0 - _743;
    float _750 = 1.0 + _743;
    float2 _830 = fract((_366 - sourceMod(coord, u_noise_scale)) * float2(5.398700237274169921875, 5.442100048065185546875));
    float2 _838 = _830 + float2(dot(_830.yx, _830 + float2(21.5351009368896484375, 14.3136997222900390625)));
    float _843 = _838.x * _838.y;
    float _851 = (fract(_843 * 95.43070220947265625) + fract(_843 * 75.0496063232421875)) - 1.0;
    float _800 = _851 + sin(3.1415927410125732421875 * (u_noise_phase + 0.3499999940395355224609375));
    float _809 = _851 + sin(3.1415927410125732421875 * (u_noise_phase + 0.699999988079071044921875));
    float _818 = _851 + sin(3.1415927410125732421875 * (u_noise_phase + 1.0499999523162841796875));
    float _409 = (((clamp((((step(0.0, _851) * (1.0 - step(0.0500000007450580596923828125, _851))) + (step(0.100000001490116119384765625, _800) * (1.0 - step(0.1500000059604644775390625, _800)))) + (step(0.20000000298023223876953125, _809) * (1.0 - step(0.25, _809)))) + (step(0.300000011920928955078125, _818) * (1.0 - step(0.3499999940395355224609375, _818))), 0.0, 1.0) * 0.550000011920928955078125) * clamp((1.0 - smoothstep(_748, _750, _746 / (_378 + _386))) - (1.0 - smoothstep(_748, _750, _746 / max(_378 - _386, 0.0))), 0.0, 1.0)) * clamp(0.449999988079071044921875 + ((((_568 * _568) + (1.0 - smoothstep(-1.03125, 3.03125, distance(sourceMod((float2x2(float2(u_rotation2.x, -u_rotation2.y), float2(u_rotation2.yx)) * (u_circle2 - _474)) + u_circle2, float2(0.20000000298023223876953125)) * float2(1.25), float2(0.125)) * 12.30769252777099609375))) - (1.0 - smoothstep(-1.7929685115814208984375, 3.7929685115814208984375, distance(sourceMod((float2x2(float2(u_rotation3.x, -u_rotation3.y), float2(u_rotation3.yx)) * (u_circle3 - _474)) + u_circle3, float2(0.2750000059604644775390625)) * float2(1.25), float2(0.171875)) * 8.9510498046875))) * 0.4000000059604644775390625), 0.0, 1.0)) * u_composite_1.y;
    float _425 = ((1.0 - smoothstep(_748, _750, _746 / _378)) * u_composite_1.x) * u_color.w;
    return mix(float4(u_color.xyz * _425, _425), float4(1.0), float4(_409));
}
`;
