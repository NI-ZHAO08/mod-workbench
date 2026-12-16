// Original geometry. Atlas rows 0–39 scales, 40–63 membranes, 64–79 trim,
// 80–87 eyes, 88–95 pupils, 96–127 underside. All joints pivot at the parent.
export function dragonClient(pkg, ns, dragons) {
  return `package ${pkg}.client;

import ${pkg}.registry.DragonRegistry;
import ${pkg}.entity.SkyDragon;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.rendering.v1.EntityModelLayerRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.EntityRendererRegistry;
import net.minecraft.client.model.EntityModel;
import net.minecraft.client.model.geom.*;
import net.minecraft.client.model.geom.builders.*;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.client.renderer.entity.MobRenderer;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import net.minecraft.resources.Identifier;
import net.minecraft.util.Mth;

public final class SkyDragonClient implements ClientModInitializer {
    private static Identifier id(String path) { return Identifier.fromNamespaceAndPath("${ns}", path); }
    private static final ModelLayerLocation LAYER = new ModelLayerLocation(id("sky_dragon"), "main");

    @Override public void onInitializeClient() {
        EntityModelLayerRegistry.registerModelLayer(LAYER, Model::layer);
${dragons.map(d => `        EntityRendererRegistry.register(DragonRegistry.TYPE_${d.id.toUpperCase()}, ctx -> new Renderer(ctx, "${d.id}", "${d.element}"));`).join("\n")}
    }

    private static final class State extends LivingEntityRenderState {
        boolean flying, sitting;
    }

    private static final class Renderer extends MobRenderer<SkyDragon, State, Model> {
        private final Identifier skin;
        Renderer(EntityRendererProvider.Context ctx, String species, String element) {
            super(ctx, new Model(ctx.bakeLayer(LAYER), element), 0.8f);
            skin = id("textures/entity/" + species + ".png");
        }
        @Override public State createRenderState() { return new State(); }
        @Override public Identifier getTextureLocation(State state) { return skin; }
        @Override public void extractRenderState(SkyDragon dragon, State state, float partialTick) {
            super.extractRenderState(dragon, state, partialTick);
            state.flying = !dragon.onGround() && !dragon.isInWater();
            state.sitting = dragon.isInSittingPose();
        }
    }

    private static final class Model extends EntityModel<State> {
        private final ModelPart anchor, body, head, tail, tip;
        Model(ModelPart root, String element) {
            super(root);
            anchor = root.getChild("anchor");
            body = anchor.getChild("body");
            head = body.getChild("head");
            tail = body.getChild("tail");
            tip = tail.getChild("tip");
            head.getChild("crown").visible = element.equals("storm");
            head.getChild("frill").visible = element.equals("frost");
            head.getChild("horns").visible = element.equals("ember");
        }
        private static CubeListBuilder cube(int u, int v, float x, float y, float z, float w, float h, float d) {
            return CubeListBuilder.create().texOffs(u,v).addBox(x,y,z,w,h,d);
        }
        private static PartDefinition joint(PartDefinition parent, String name, CubeListBuilder shape, float x, float y, float z) {
            return parent.addOrReplaceChild(name, shape, PartPose.offset(x,y,z));
        }
        static LayerDefinition layer() {
            MeshDefinition mesh = new MeshDefinition();
            PartDefinition anchor = joint(mesh.getRoot(), "anchor", CubeListBuilder.create(), 0,24,0);
            PartDefinition body = joint(anchor, "body", cube(0,0,-7,-6,-10,14,11,21)
                .texOffs(0,96).addBox(-5,4,-9,10,2,18)
                .texOffs(74,0).addBox(-4,-9,-16,8,10,9)
                .texOffs(0,64).addBox(-1,-9,6,2,4,4), 0,-13,0);
            PartDefinition head = joint(body,"head",cube(68,0,-5,-6,-9,10,9,10)
                .texOffs(64,21).addBox(-3.5f,-2,-15,7,4,7)
                .texOffs(66,96).addBox(-3,2,-14,6,1,6)
                .texOffs(0,80).addBox(-5.2f,-4,-8,10.4f,3,3)
                .texOffs(0,88).addBox(-5.35f,-4,-7,10.7f,3,1)
                .texOffs(30,88).addBox(-2.6f,-2.2f,-14,1,1,1)
                .texOffs(34,88).addBox(1.6f,-2.2f,-14,1,1,1), 0,-7,-14);
            joint(head,"horns", cube(12,64,-5,-9,-3,2,5,4).texOffs(12,64).addBox(3,-9,-3,2,5,4)
                .texOffs(26,64).addBox(-5,-11,0,2,3,4).texOffs(26,64).addBox(3,-11,0,2,3,4),0,0,0);
            joint(head,"frill", cube(0,64,-9,-5,-4,4,6,2).texOffs(0,64).addBox(5,-5,-4,4,6,2)
                .texOffs(20,64).addBox(-1,-10,-6,2,4,7),0,0,0);
            joint(head,"crown", cube(0,64,-1,-12,-6,2,6,2).texOffs(0,64).addBox(-4,-10,-4,2,5,2)
                .texOffs(0,64).addBox(2,-10,-4,2,5,2).texOffs(0,80).addBox(-1.5f,-7,-10,3,3,2),0,0,0);
            PartDefinition tail = joint(body,"tail",cube(0,0,-4,-3,0,8,7,14)
                .texOffs(0,64).addBox(-1,-6,4,2,4,4),0,0,10);
            joint(tail,"tip",cube(12,0,-2,-2,0,4,4,13)
                .texOffs(0,64).addBox(-3,-3,10,6,6,5).texOffs(24,64).addBox(-1,-1,15,2,2,4),0,0,13);
            for (int s : new int[]{-1,1}) {
                for (int z : new int[]{-7,7}) {
                    joint(body, "leg"+s+"_"+z, cube(88,20,-2.5f,-1,-2.5f,5,10,5)
                        .texOffs(0,64).addBox(-2.5f,8,-4,5,3,6),s*5,2,z);
                }
                PartDefinition wing = joint(body,"wing"+s,cube(0,1,s<0?-15:0,-1,-1,15,2,3)
                    .texOffs(0,40).addBox(s<0?-15:0,0,2,15,1,14)
                    .texOffs(0,64).addBox(s<0?-15:13,-2,-2,2,4,4),s*5,-5,-7);
                joint(wing,"fan",cube(0,4,s<0?-17:0,-1,0,17,2,2)
                    .texOffs(42,40).addBox(s<0?-8:0,0,2,8,1,17)
                    .texOffs(80,40).addBox(s<0?-14:8,0,2,6,1,12)
                    .texOffs(60,64).addBox(s<0?-19:14,0,2,5,1,6),15*s,0,0);
            }
            return LayerDefinition.create(mesh,128,128);
        }

        @Override public void setupAnim(State state) {
            super.setupAnim(state);
            float t = state.ageInTicks;
            anchor.xScale = anchor.yScale = anchor.zScale = state.isBaby ? 0.5f : 1f;
            body.y += state.sitting ? 6 : 0.32f * Mth.sin(t*0.1f);
            head.yRot = Mth.clamp(state.yRot, -45,45) * Mth.DEG_TO_RAD;
            head.xRot = state.xRot * Mth.DEG_TO_RAD * 0.65f + Mth.sin(t*0.11f)*0.05f;
            tail.yRot = Mth.sin(t*0.085f) * 0.29f;
            tail.xRot = state.flying ? 0.05f : -0.22f;
            tip.yRot = Mth.sin(t*0.085f-0.9f)*0.38f;
            for (int s : new int[]{-1,1}) {
                ModelPart wing = body.getChild("wing"+s);
                wing.zRot = s*(state.flying ? Mth.sin(t*0.46f)*0.72f-0.28f : -0.89f+0.04f*Mth.sin(t*0.1f));
                wing.yRot = -s*(state.flying ? 0.1f : 1.18f);
                wing.getChild("fan").zRot = s*(state.flying ? Mth.sin(t*0.46f-0.9f)*0.38f : 2.5f);
                for (int z : new int[]{-7,7}) body.getChild("leg"+s+"_"+z).xRot =
                    state.sitting ? Math.signum(z)*1.28f : state.flying ? 1.03f :
                    Mth.cos(state.walkAnimationPos*0.68f)*state.walkAnimationSpeed*s*Math.signum(z)*0.8f;
            }
        }
    }
}
`;
}
