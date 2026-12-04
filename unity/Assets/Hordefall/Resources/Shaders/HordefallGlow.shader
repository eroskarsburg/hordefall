// Sem iluminação, aditivo ou transparente: partículas, projéteis, áreas, raios, coletáveis e brilhos.
// Independente do pipeline (URP ou Built-in). Cor por vértice × cor do material × cor por instância.
// _Soft esmaece a borda dos discos (UV radial). A névoa apaga o brilho ao longe.
Shader "Hordefall/Glow"
{
    Properties
    {
        _BaseMap ("Textura", 2D) = "white" {}
        _BaseColor ("Cor", Color) = (1, 1, 1, 1)
        _InstColor ("Cor da instância", Color) = (1, 1, 1, 1)
        [Enum(UnityEngine.Rendering.BlendMode)] _SrcBlend ("Src", Float) = 1
        [Enum(UnityEngine.Rendering.BlendMode)] _DstBlend ("Dst", Float) = 1
        _Soft ("Borda suave (disco)", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType" = "Transparent" "Queue" = "Transparent" "IgnoreProjector" = "True" }
        Pass
        {
            Blend [_SrcBlend] [_DstBlend]
            ZWrite Off
            Cull Off
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_instancing
            #pragma target 3.0
            #include "UnityCG.cginc"

            sampler2D _BaseMap;
            float4 _BaseMap_ST;
            float4 _BaseColor;
            float _Soft;
            float _SrcBlend;
            float _DstBlend;
            float4 _HfFog;

            UNITY_INSTANCING_BUFFER_START(Props)
                UNITY_DEFINE_INSTANCED_PROP(float4, _InstColor)
            UNITY_INSTANCING_BUFFER_END(Props)

            struct appdata
            {
                float4 vertex : POSITION;
                float2 uv : TEXCOORD0;
                float4 color : COLOR;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct v2f
            {
                float4 pos : SV_POSITION;
                float2 uv : TEXCOORD0;
                float4 color : COLOR;
                float dist : TEXCOORD1;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            v2f vert(appdata v)
            {
                v2f o;
                UNITY_SETUP_INSTANCE_ID(v);
                UNITY_TRANSFER_INSTANCE_ID(v, o);
                float3 w = mul(unity_ObjectToWorld, v.vertex).xyz;
                o.pos = UnityWorldToClipPos(w);
                o.uv = v.uv;
                o.color = v.color;
                o.dist = length(_WorldSpaceCameraPos - w);
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(i);
                float4 c = tex2D(_BaseMap, i.uv * _BaseMap_ST.xy + _BaseMap_ST.zw) * _BaseColor * i.color * UNITY_ACCESS_INSTANCED_PROP(Props, _InstColor);
                if (_Soft > 0)
                {
                    float r = length(i.uv - 0.5) * 2;
                    c.a *= saturate((1 - r) / _Soft);
                }
                float fog = _HfFog.y > _HfFog.x ? saturate((_HfFog.y - i.dist) / (_HfFog.y - _HfFog.x)) : 1;
                // aditivo (Dst = One): pré-multiplica pelo alfa para as bordas suaves funcionarem
                if (_DstBlend == 1) c.rgb *= c.a;
                c.rgb *= fog;
                c.a *= fog;
                return c;
            }
            ENDCG
        }
    }
}
