// Tame ownership, age and the stay command are serialized by TamableAnimal.
export function dragonEntity(pkg) {
  return `package ${pkg}.entity;

import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.*;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.effect.*;
import net.minecraft.world.entity.*;
import net.minecraft.world.entity.ai.goal.*;
import net.minecraft.world.entity.ai.goal.target.*;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.Vec3;
import net.minecraft.network.chat.Component;
import net.minecraft.core.Holder;
import net.minecraft.world.level.storage.ValueInput;
import net.minecraft.world.level.storage.ValueOutput;

public final class SkyDragon extends TamableAnimal {
    public record Traits(Item food, int growthTicks, float thrust, Holder<MobEffect> aura, ParticleOptions spark, Item scale, float seatHeight) {}
    private final Traits traits;
    private long nextMolt;

    public SkyDragon(EntityType<? extends SkyDragon> type, Level level, Traits traits) {
        super(type, level);
        this.traits = traits;
    }

    @Override protected void registerGoals() {
        goalSelector.addGoal(0, new FloatGoal(this));
        goalSelector.addGoal(1, new SitWhenOrderedToGoal(this));
        goalSelector.addGoal(2, new MeleeAttackGoal(this, 1.18, true) {
            @Override public boolean canUse() {
                return !isBaby() && !isVehicle() && !isOrderedToSit() && super.canUse();
            }
        });
        goalSelector.addGoal(3, new FollowOwnerGoal(this, 1.2, 7, 2.5f));
        goalSelector.addGoal(5, new WaterAvoidingRandomStrollGoal(this, 0.85));
        goalSelector.addGoal(6, new LookAtPlayerGoal(this, Player.class, 9));
        goalSelector.addGoal(7, new RandomLookAroundGoal(this));
        targetSelector.addGoal(1, new OwnerHurtByTargetGoal(this));
        targetSelector.addGoal(2, new OwnerHurtTargetGoal(this));
    }

    public void hatch() {
        setAge(-traits.growthTicks());
        setPersistenceRequired();
    }

    @Override protected void addAdditionalSaveData(ValueOutput data) {
        super.addAdditionalSaveData(data);
        data.putLong("NextMolt", nextMolt);
    }
    @Override protected void readAdditionalSaveData(ValueInput data) {
        super.readAdditionalSaveData(data);
        nextMolt = data.getLongOr("NextMolt", 0L);
    }

    @Override public boolean isFood(ItemStack stack) { return stack.is(traits.food()); }
    @Override public AgeableMob getBreedOffspring(ServerLevel level, AgeableMob other) { return null; }

    @Override public InteractionResult mobInteract(Player player, InteractionHand hand) {
        ItemStack stack = player.getItemInHand(hand);
        if (isTame() && !isOwnedBy(player)) return InteractionResult.PASS;
        if (isFood(stack)) {
            if (!level().isClientSide()) {
                if (!isTame()) {
                    tame(player);
                    setPersistenceRequired();
                    getNavigation().stop();
                    level().broadcastEntityEvent(this, (byte)7);
                } else if (isBaby() || getHealth() < getMaxHealth()) {
                    heal(6);
                    if (isBaby()) setAge(Math.min(0, getAge() + traits.growthTicks() / 6));
                    level().broadcastEntityEvent(this, (byte)7);
                } else if (level() instanceof ServerLevel server && server.getGameTime() >= nextMolt) {
                    if (spawnAtLocation(server, traits.scale()) != null) {
                        nextMolt = server.getGameTime() + 6000L;
                        stack.consume(1, player);
                        player.displayClientMessage(Component.literal("收到了龙鳞 · 可用来制作呼风铃"), true);
                    }
                    return InteractionResult.SUCCESS;
                } else {
                    long remaining = (nextMolt - level().getGameTime() + 19) / 20;
                    player.displayClientMessage(Component.literal("已吃饱 · 再过 " + remaining + " 秒可获赠龙鳞"), true);
                    return InteractionResult.SUCCESS;
                }
                stack.consume(1, player);
                status(player);
            }
            return InteractionResult.SUCCESS;
        }
        if (!stack.isEmpty()) return super.mobInteract(player, hand);
        if (!level().isClientSide()) {
            if (!isTame()) {
                player.displayClientMessage(Component.literal("最爱吃 ").append(traits.food().getName()), true);
            } else if (player.isShiftKeyDown()) {
                setOrderedToSit(!isOrderedToSit());
                getNavigation().stop();
                setTarget(null);
                player.displayClientMessage(Component.literal(isOrderedToSit() ? "原地等候" : "跟随主人"), true);
            } else if (isBaby()) status(player);
            else if (!isVehicle()) {
                setOrderedToSit(false);
                setInSittingPose(false);
                getNavigation().stop();
                setTarget(null);
                if (player.startRiding(this)) {
                    player.displayClientMessage(Component.literal("按 W 朝视线方向飞行，松开悬停，潜行离开"), true);
                    protect(player);
                }
            }
        }
        return InteractionResult.SUCCESS;
    }

    private void status(Player player) {
        String msg = isBaby() ? "已结契 · 距成年约 " + ((-getAge() + 19) / 20) + " 秒，喂食可加速" : "已成年 · 空手右键骑乘";
        player.displayClientMessage(Component.literal(msg), true);
    }

    private void protect(Player player) {
        player.addEffect(new MobEffectInstance(traits.aura(), 300, 0, false, false, true));
        player.addEffect(new MobEffectInstance(MobEffects.SLOW_FALLING, 200, 0, false, false, true));
    }

    @Override public LivingEntity getControllingPassenger() {
        return !isBaby() && getFirstPassenger() instanceof Player p && isOwnedBy(p) ? p : null;
    }

    @Override protected Vec3 getPassengerAttachmentPoint(Entity passenger, EntityDimensions dimensions, float scale) {
        return new Vec3(0, traits.seatHeight() * scale, 0);
    }

    @Override protected void tickRidden(Player player, Vec3 input) {
        super.tickRidden(player, input);
        setRot(player.getYRot(), player.getXRot() * 0.4f);
        yBodyRot = getYRot();
        setYHeadRot(yBodyRot);
        resetFallDistance();
        if (!level().isClientSide() && tickCount % 40 == 0) protect(player);
    }

    @Override protected Vec3 getRiddenInput(Player p, Vec3 ignored) {
        double pitch = Math.toRadians(p.getXRot());
        double f = p.zza > 0 ? p.zza : p.zza * 0.45;
        return new Vec3(p.xxa * 0.6, -Math.sin(pitch) * f, Math.cos(pitch) * f);
    }

    @Override public void travel(Vec3 input) {
        if (getControllingPassenger() == null) {
            super.travel(input);
            if (!onGround() && getDeltaMovement().y < -0.22)
                setDeltaMovement(getDeltaMovement().multiply(1, 0.65, 1));
            return;
        }
        setDeltaMovement(getDeltaMovement().scale(0.72));
        moveRelative(traits.thrust(), input);
        move(MoverType.SELF, getDeltaMovement());
        resetFallDistance();
    }

    @Override public void tick() {
        setNoGravity(getControllingPassenger() != null);
        super.tick();
        if (level().isClientSide() && isVehicle() && tickCount % 3 == 0)
            level().addParticle(traits.spark(), getX(), getY()+0.8, getZ(), 0, 0.01, 0);
    }

    @Override public boolean causeFallDamage(double height, float factor, DamageSource source) { return false; }
}
`;
}

// Only relocate the owner's unmounted companions and only to clear, supported spaces.
export function windChime(pkg) {
  return `package ${pkg}.item;

import ${pkg}.entity.SkyDragon;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.world.*;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.phys.Vec3;

public final class WindChime extends Item {
    public WindChime(Properties properties) { super(properties); }
    @Override public InteractionResult use(Level level, Player player, InteractionHand hand) {
        if (level instanceof ServerLevel server) {
            var pets = server.getEntitiesOfClass(SkyDragon.class, player.getBoundingBox().inflate(64),
                d -> d.isAlive() && d.isOwnedBy(player) && !d.isVehicle() && !d.isPassenger()
                    && !d.isLeashed() && d.distanceToSqr(player) <= 4096);
            int called = 0;
            for (SkyDragon d : pets) {
                if (call(server, player.blockPosition(), d)) called++;
            }
            player.getCooldowns().addCooldown(player.getItemInHand(hand), 60);
            player.playSound(SoundEvents.AMETHYST_BLOCK_CHIME, 1.4f, 0.8f);
            String note = pets.isEmpty() ? "64 格内没有可召回的伙伴" :
                "召回 " + called + " / " + pets.size() + (called < pets.size() ? " · 请在空地上重试" : "");
            player.displayClientMessage(Component.literal(note), true);
        }
        return InteractionResult.SUCCESS;
    }
    private static boolean call(ServerLevel level, BlockPos center, SkyDragon d) {
        for (int r = 2; r <= 5; r++) for (int x = -r; x <= r; x++) for (int z = -r; z <= r; z++) {
            if (Math.max(Math.abs(x),Math.abs(z)) != r) continue;
            for (int dy : new int[]{0,1,-1}) {
                BlockPos pos = center.offset(x,dy,z);
                if (!level.isLoaded(pos) || !level.getWorldBorder().isWithinBounds(pos)) continue;
                var floor = level.getBlockState(pos.below());
                if (!floor.isFaceSturdy(level,pos.below(),Direction.UP)
                    || floor.is(Blocks.MAGMA_BLOCK) || floor.is(Blocks.CACTUS)) continue;
                Vec3 target = Vec3.atBottomCenterOf(pos);
                var box = d.getBoundingBox().move(target.subtract(d.position()));
                if (!level.noCollision(d, box) || level.containsAnyLiquid(box)
                    || level.getBlockStates(box).anyMatch(state -> !state.isAir())
                    || !level.getEntities(d, box).isEmpty()) continue;
                d.getNavigation().stop();
                d.setOrderedToSit(false);
                d.setInSittingPose(false);
                d.setTarget(null);
                d.teleportTo(target.x,target.y,target.z);
                d.setDeltaMovement(Vec3.ZERO);
                d.resetFallDistance();
                level.sendParticles(ParticleTypes.END_ROD,target.x,target.y+1,target.z,12,0.45,0.3,0.45,0.03);
                return true;
            }
        }
        return false;
    }
}
`;
}

export function eggBlock(pkg) {
  return `package ${pkg}.block;

import ${pkg}.entity.SkyDragon;
import net.minecraft.core.BlockPos;
import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.RandomSource;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.*;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.*;
import net.minecraft.world.level.block.*;
import net.minecraft.world.level.block.state.*;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;
import net.minecraft.world.level.block.state.properties.IntegerProperty;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.shapes.*;

public final class BroodEgg extends Block {
    public static final IntegerProperty STAGE = BlockStateProperties.AGE_3;
    private final EntityType<SkyDragon> species;
    private final Block base;
    private final int interval;
    private final ParticleOptions particle;

    public BroodEgg(Properties settings, EntityType<SkyDragon> species, Block base, int seconds, ParticleOptions particle) {
        super(settings);
        this.species = species;
        this.base = base;
        this.interval = seconds * 5;
        this.particle = particle;
        registerDefaultState(defaultBlockState().setValue(STAGE, 0));
    }
    @Override protected void createBlockStateDefinition(StateDefinition.Builder<Block,BlockState> builder) {
        builder.add(STAGE);
    }
    @Override protected VoxelShape getShape(BlockState state, BlockGetter level, BlockPos pos, CollisionContext ctx) {
        return Block.box(3,0,3,13,14,13);
    }
    @Override protected void onPlace(BlockState state, Level level, BlockPos pos, BlockState old, boolean moved) {
        if (!level.isClientSide() && !old.is(this)) level.scheduleTick(pos, this, interval);
    }
    private boolean ready(Level level, BlockPos pos) {
        return level.getBlockState(pos.below()).is(base);
    }
    @Override protected InteractionResult useWithoutItem(BlockState state, Level level, BlockPos pos, Player p, BlockHitResult hit) {
        if (!level.isClientSide()) {
            Component hint = !ready(level, pos) ? Component.literal("请把蛋放在 ").append(base.getName()).append(" 上面")
                : Component.literal("孵化进度 " + state.getValue(STAGE)*25 + "% · 请保持上方两格通畅");
            p.displayClientMessage(hint, true);
        }
        return InteractionResult.SUCCESS;
    }
    @Override protected void tick(BlockState state, ServerLevel level, BlockPos pos, RandomSource random) {
        if (ready(level, pos)) {
            int age = state.getValue(STAGE);
            level.sendParticles(particle,pos.getX()+0.5,pos.getY()+0.8,pos.getZ()+0.5,12,0.3,0.4,0.3,0.02);
            if (age < 3) {
                level.setBlock(pos, state.setValue(STAGE, age+1), Block.UPDATE_ALL);
            } else if (level.isEmptyBlock(pos.above()) && level.isEmptyBlock(pos.above(2))) {
                SkyDragon baby = species.create(level, EntitySpawnReason.BREEDING);
                if (baby != null) {
                    baby.hatch();
                    baby.snapTo(pos.getX()+0.5, pos.getY()+1, pos.getZ()+0.5, 0, 0);
                    if (level.noCollision(baby) && level.addFreshEntity(baby)) {
                        level.removeBlock(pos, false);
                        return;
                    }
                }
            }
        }
        level.scheduleTick(pos, this, interval);
    }
}
`;
}
