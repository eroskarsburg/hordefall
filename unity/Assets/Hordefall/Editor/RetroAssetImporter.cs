// RetroAssetImporter.cs — script de Editor (assembly Hordefall.Editor).
//
// Aplica automaticamente, a tudo que for importado dentro de uma pasta Retro/ (ex.: Resources/Retro/Renato):
//  - TEXTURAS: Filter Mode Point (sem filtro), sem mipmaps, sem compressão (RGBA32, também no
//    WebGL), tamanho máximo 256, Clamp, sRGB. É isso que mantém cada pixel do Pixel8r nítido.
//  - MODELOS (FBX): rig Generic (as ações Correr/Pular/Deslizar tocam direto no esqueleto do
//    próprio modelo, sem retarget), normais do arquivo (faces chapadas), sem materiais importados,
//    compressão de animação "Optimal", sem câmeras e luzes; Correr e Deslizar em loop.
// Assim ninguém precisa lembrar de ajustar textura por textura.

using UnityEditor;
using UnityEngine;

namespace Hordefall.EditorTools
{
    public class RetroAssetImporter : AssetPostprocessor
    {
        const string RetroFolder = "/Retro/";
        const int MaxTextureSize = 256;

        static bool IsRetro(string path) => path.Replace('\\', '/').Contains(RetroFolder);

        void OnPreprocessTexture()
        {
            if (!IsRetro(assetPath)) return;
            var ti = (TextureImporter)assetImporter;

            ti.textureType = TextureImporterType.Default;
            ti.sRGBTexture = true;
            ti.alphaSource = TextureImporterAlphaSource.FromInput;
            ti.mipmapEnabled = false;                 // mip = borrão ao longe; retrô fica nítido
            ti.filterMode = FilterMode.Point;         // pixel duro
            ti.anisoLevel = 0;
            ti.wrapMode = TextureWrapMode.Clamp;      // evita sangrar a borda oposta do atlas
            ti.npotScale = TextureImporterNPOTScale.None;
            ti.maxTextureSize = MaxTextureSize;
            ti.textureCompression = TextureImporterCompression.Uncompressed;
            ti.crunchedCompression = false;

            // WebGL: formato sem compressão explícito (DXT/ETC/ASTC criariam blocos e mudariam a paleta)
            var webgl = ti.GetPlatformTextureSettings("WebGL");
            webgl.overridden = true;
            webgl.maxTextureSize = MaxTextureSize;
            webgl.format = TextureImporterFormat.RGBA32;
            webgl.textureCompression = TextureImporterCompression.Uncompressed;
            ti.SetPlatformTextureSettings(webgl);
        }

        void OnPreprocessModel()
        {
            if (!IsRetro(assetPath)) return;
            var mi = (ModelImporter)assetImporter;

            mi.globalScale = 1f;
            mi.useFileScale = true;
            mi.importCameras = false;
            mi.importLights = false;
            mi.importVisibility = false;
            mi.importBlendShapes = false;
            mi.meshCompression = ModelImporterMeshCompression.Off;   // poucos vértices: não vale o artefato
            mi.isReadable = false;                                    // economiza memória
            mi.optimizeMeshPolygons = true;
            mi.optimizeMeshVertices = true;
            mi.importNormals = ModelImporterNormals.Import;           // faces chapadas vêm do Blender
            mi.importTangents = ModelImporterTangents.None;           // sem normal map
            mi.materialImportMode = ModelImporterMaterialImportMode.None;

            mi.animationType = ModelImporterAnimationType.Generic;
            mi.avatarSetup = ModelImporterAvatarSetup.CreateFromThisModel;
            mi.animationCompression = ModelImporterAnimationCompression.Optimal;
            mi.resampleCurves = true;
        }

        void OnPreprocessAnimation()
        {
            if (!IsRetro(assetPath)) return;
            var mi = (ModelImporter)assetImporter;
            var clips = mi.defaultClipAnimations;
            if (clips == null || clips.Length == 0) return;
            foreach (var c in clips)
            {
                // a corrida e o deslize repetem; o pulo toca uma vez
                bool loop = c.name.Contains("Correr") || c.name.Contains("Deslizar");
                c.loopTime = loop;
                c.loopPose = loop;
            }
            mi.clipAnimations = clips;
        }

        void OnPostprocessModel(GameObject root)
        {
            if (!IsRetro(assetPath)) return;
            // 1 a 2 ossos por vértice bastam para low-poly e reduzem o custo de skinning no WebGL
            foreach (var smr in root.GetComponentsInChildren<SkinnedMeshRenderer>(true))
            {
                smr.quality = SkinQuality.Bone2;
                smr.updateWhenOffscreen = false;
            }
        }
    }
}
