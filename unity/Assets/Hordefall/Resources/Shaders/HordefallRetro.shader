// Iluminação simples e barata para WebGL, independente do pipeline (funciona no URP e no Built-in):
// lambert de uma luz direcional + ambiente + contorno + névoa linear, todos por variáveis globais
// definidas pelo WorldView (_HfLightDir, _HfLightColor, _HfAmbient, _HfRim, _HfFogColor, _HfFog).
// Cor por vértice, textura opcional e cor/flash por instância (Graphics.RenderMeshInstanced).
Shader "Hordefall/Retro"
{
    Properties
    {
        _BaseMap ("Textura", 2D) = "white" {}
        _BaseColor ("Cor", Color) = (1, 1, 1, 1)
        _UseVertexColor ("Usar cor do vértice", Float) = 1
        _Emission ("Emissão", Float) = 0
        _InstColor ("Cor da instância", Color) = (1, 1, 1, 1)
        _InstFlash ("Flash da instância", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType" = "Opaque" "Queue" = "Geometry" }
        Pass
        {
            Cull Back
            ZWrite On
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_instancing
            #pragma target 3.0
            #include "UnityCG.cginc"

            sampler2D _BaseMap;
            float4 _BaseMap_ST;
            float4 _BaseColor;
            float _UseVertexColor;
            float _Emission;
            float4 _HfLightDir;
            float4 _HfLightColor;
            float4 _HfAmbient;
            float4 _HfRim;
            float4 _HfFogColor;
            float4 _HfFog; // x = início, y = fim
            float4 _HfLantern; // xyz = posição, w = alcance
            float4 _HfLanternColor; // rgb × intensidade

            UNITY_INSTANCING_BUFFER_START(Props)
                UNITY_DEFINE_INSTANCED_PROP(float4, _InstColor)
                UNITY_DEFINE_INSTANCED_PROP(float, _InstFlash)
            UNITY_INSTANCING_BUFFER_END(Props)

            struct appdata
            {
                float4 vertex : POSITION;
                float3 normal : NORMAL;
                float2 uv : TEXCOORD0;
                float4 color : COLOR;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct v2f
            {
                float4 pos : SV_POSITION;
                float2 uv : TEXCOORD0;
                float3 normal : TEXCOORD1;
                float3 world : TEXCOORD2;
                float4 color : COLOR;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            v2f vert(appdata v)
            {
                v2f o;
                UNITY_SETUP_INSTANCE_ID(v);
                UNITY_TRANSFER_INSTANCE_ID(v, o);
                o.world = mul(unity_ObjectToWorld, v.vertex).xyz;
                o.pos = UnityWorldToClipPos(o.world);
                o.normal = UnityObjectToWorldNormal(v.normal);
                o.uv = TRANSFORM_TEX(v.uv, _BaseMap);
                o.color = lerp(float4(1, 1, 1, 1), v.color, _UseVertexColor);
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(i);
                float4 inst = UNITY_ACCESS_INSTANCED_PROP(Props, _InstColor);
                float flash = UNITY_ACCESS_INSTANCED_PROP(Props, _InstFlash);
                float4 albedo = tex2D(_BaseMap, i.uv) * _BaseColor * i.color * inst;
                float3 n = normalize(i.normal);
                float3 toCam = _WorldSpaceCameraPos - i.world;
                float dist = length(toCam);
                float ndl = saturate(dot(n, normalize(_HfLightDir.xyz)));
                float rim = pow(1 - saturate(dot(n, toCam / max(dist, 1e-4))), 3) * _HfRim.a;
                // lanterna do herói (luz pontual)
                float3 toL = _HfLantern.xyz - i.world;
                float dl = length(toL);
                float att = _HfLantern.w > 0 ? saturate(1 - dl / _HfLantern.w) : 0;
                float lamp = att * att * saturate(dot(n, toL / max(dl, 1e-4)) * 0.75 + 0.25);
                float3 lit = albedo.rgb * (_HfAmbient.rgb + _HfLightColor.rgb * ndl + _HfLanternColor.rgb * lamp) + _HfRim.rgb * rim;
                lit = lerp(lit, albedo.rgb, saturate(_Emission));
                lit = lerp(lit, float3(1, 1, 1), saturate(flash));
                float fog = _HfFog.y > _HfFog.x ? saturate((_HfFog.y - dist) / (_HfFog.y - _HfFog.x)) : 1;
                return fixed4(lerp(_HfFogColor.rgb, lit, fog), 1);
            }
            ENDCG
        }
    }
}
